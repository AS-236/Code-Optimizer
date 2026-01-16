#!/usr/bin/env python
import ast
from typing import List, Dict, Any, Optional, Set, Tuple
import hashlib
from dataclasses import dataclass, field
from functools import lru_cache
from constants import (
    PRINCIPLE_CORRECTNESS, PRINCIPLE_LOGIC, PRINCIPLE_RELIABILITY, PRINCIPLE_PERFORMANCE,
    PRINCIPLE_KISS, PRINCIPLE_DRY, PRINCIPLE_SOLID_SRP, PRINCIPLE_LAW_OF_DEMETER,
    PRINCIPLE_COMPILE, PRINCIPLE_YAGNI, PRINCIPLE_SOC
)

MAX_CODE_LENGTH = 200_000
DEFAULT_THRESHOLDS = {
    'max_complexity': 5,
    'max_methods': 7,
    'max_dots': 2,
    'max_args': 4,
    'max_nested_depth': 2
}

@dataclass
class AnalysisContext:
    thresholds: Dict[str, int]
    findings: List[Dict[str, Any]] = field(default_factory=list)
    depth: int = 0
    max_depth: int = 0
    in_function: bool = False
    stmt_hash_counts: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    list_defs: Dict[str, int] = field(default_factory=dict)
    seen_hashes: Set[str] = field(default_factory=set)

    def add_finding(self, pattern: str, principle: str, lineno: Any, message: str):
        self.findings.append({
            "pattern": pattern,
            "principle": principle,
            "lineno": lineno,
            "message": message
        })

    def enter_loop(self):
        self.depth += 1
        if self.depth > self.max_depth:
            self.max_depth = self.depth

    def exit_loop(self):
        self.depth = max(0, self.depth - 1)

@lru_cache(maxsize=1024)
def is_constant_true(node_type: str, node_value: Any) -> bool:
    return node_type == 'Constant' and node_value is True

def node_hash(node: ast.AST) -> str:
    dump = ast.dump(node, include_attributes=False)
    return hashlib.md5(dump.encode("utf-8"), usedforsecurity=False).hexdigest()

def calculate_complexity(node: ast.AST) -> int:
    complexity = 1
    
    for child in ast.walk(node):
        node_type = type(child).__name__
        
        if node_type in ('If', 'While', 'For', 'AsyncFor', 'With', 
                        'AsyncWith', 'ExceptHandler', 'Assert', 
                        'ListComp', 'DictComp', 'SetComp'):
            complexity += 1
        elif node_type == 'BoolOp':
            complexity += len(child.values) - 1
    
    return complexity

def count_attribute_depth(node: ast.Attribute) -> int:
    depth = 0
    current = node
    while isinstance(current, ast.Attribute):
        depth += 1
        current = current.value
    return depth


class OptimizedAnalyzer(ast.NodeVisitor):
    def __init__(self, thresholds: Optional[Dict[str, int]] = None):
        merged_thresholds = DEFAULT_THRESHOLDS.copy()
        if thresholds:
            merged_thresholds.update(thresholds)
            
        self.ctx = AnalysisContext(
            thresholds=merged_thresholds
        )

    def visit_For(self, node: ast.For):
        self.ctx.enter_loop()
        self.generic_visit(node)
        self.ctx.exit_loop()

    def visit_While(self, node: ast.While):
        if is_constant_true(type(node.test).__name__, 
                           getattr(node.test, 'value', None)):
            has_break = any(isinstance(n, ast.Break) for n in ast.walk(node))
            if not has_break:
                self.ctx.add_finding(
                    "Infinite Loop", PRINCIPLE_CORRECTNESS, node.lineno,
                    "Infinite loop detected (while True without break)."
                )
        
        self.ctx.enter_loop()
        self.generic_visit(node)
        self.ctx.exit_loop()

    def visit_FunctionDef(self, node: ast.FunctionDef):
        arg_count = len(node.args.args)
        if arg_count > self.ctx.thresholds['max_args']:
            self.ctx.add_finding(
                "Too Many Arguments", PRINCIPLE_KISS, node.lineno,
                f"Function '{node.name}' has {arg_count} args (max {self.ctx.thresholds['max_args']})."
            )

        complexity = calculate_complexity(node)
        if complexity > self.ctx.thresholds['max_complexity']:
            self.ctx.add_finding(
                "High Complexity", f"{PRINCIPLE_KISS} / Maintainability", node.lineno,
                f"Function '{node.name}' is too complex (Score: {complexity})."
            )

        if node.args.defaults:
            for def_node in node.args.defaults:
                if isinstance(def_node, (ast.List, ast.Dict, ast.Set)):
                    self.ctx.add_finding(
                        "Mutable Default Argument", PRINCIPLE_RELIABILITY,
                        getattr(def_node, 'lineno', node.lineno),
                        f"Mutable default argument detected in '{node.name}'."
                    )

        prev_stmt_map = self.ctx.stmt_hash_counts
        prev_in_function = self.ctx.in_function
        self.ctx.stmt_hash_counts = {}
        self.ctx.in_function = True

        self._visit_statements_with_checks(node.body)

        self.ctx.stmt_hash_counts = prev_stmt_map
        self.ctx.in_function = prev_in_function
        
        for decorator in node.decorator_list:
            self.visit(decorator)

    def visit_ClassDef(self, node: ast.ClassDef):
        method_count = sum(1 for n in node.body 
                          if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)))
        
        if method_count > self.ctx.thresholds['max_methods']:
            self.ctx.add_finding(
                "God Class Detected", PRINCIPLE_SOLID_SRP, node.lineno,
                f"Class '{node.name}' has {method_count} methods. Split responsibilities."
            )
        
        self.generic_visit(node)

    def visit_Assign(self, node: ast.Assign):
        if len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            target_name = node.targets[0].id
            
            if isinstance(node.value, (ast.List, ast.ListComp)):
                self.ctx.list_defs[target_name] = node.lineno
            elif (isinstance(node.value, ast.Call) and 
                  isinstance(node.value.func, ast.Name) and 
                  node.value.func.id == 'list'):
                self.ctx.list_defs[target_name] = node.lineno
        
        self.generic_visit(node)

    def visit_Expr(self, node: ast.Expr):
        if (isinstance(node.value, ast.Call) and
            isinstance(node.value.func, ast.Attribute) and
            node.value.func.attr == "append" and
            isinstance(node.value.func.value, ast.Name)):
            
            varname = node.value.func.value.id
            if self.ctx.depth > 0 and varname in self.ctx.list_defs:
                self.ctx.add_finding(
                    "Inefficient List Append", PRINCIPLE_PERFORMANCE, node.lineno,
                    f"List append inside loop for '{varname}'. Use comprehension."
                )
        
        self.generic_visit(node)

    def visit_Attribute(self, node: ast.Attribute):
        depth = count_attribute_depth(node)
        
        if depth > self.ctx.thresholds['max_dots']:
            self.ctx.add_finding(
                "Excessive Chaining", PRINCIPLE_LAW_OF_DEMETER, node.lineno,
                f"Found chain with depth {depth}. 'Don't talk to strangers'."
            )
        
        self.generic_visit(node)

    def visit_ListComp(self, node: ast.ListComp):
        for generator in node.generators:
            if isinstance(generator.iter, (ast.ListComp, ast.GeneratorExp)):
                self.ctx.add_finding(
                    "Nested Comprehension", f"{PRINCIPLE_KISS} / Readability", node.lineno,
                    "Nested comprehension detected. Readability > Cleverness."
                )
                break
        
        self.ctx.enter_loop()
        self.generic_visit(node)
        self.ctx.exit_loop()

    def visit_Try(self, node: ast.Try):
        for handler in node.handlers:
            if handler.type is None:
                self.ctx.add_finding(
                    "Bare Except", PRINCIPLE_RELIABILITY, handler.lineno,
                    "Bare 'except:' detected. Catch specific exceptions."
                )
        
        self.generic_visit(node)

    def visit_If(self, node: ast.If):
        seen_tests = []
        current = node
        
        while isinstance(current, ast.If):
            test_dump = ast.dump(current.test, include_attributes=False)
            if test_dump in seen_tests:
                self.ctx.add_finding(
                    "Redundant Condition", f"{PRINCIPLE_LOGIC} / {PRINCIPLE_DRY}", current.lineno,
                    "Redundant if/elif condition detected."
                )
                break
            seen_tests.append(test_dump)
            
            if (current.orelse and len(current.orelse) == 1 and 
                isinstance(current.orelse[0], ast.If)):
                current = current.orelse[0]
            else:
                break
        
        self.generic_visit(node)

    def visit_Module(self, node: ast.Module):
        has_definitions = any(isinstance(n, (ast.FunctionDef, ast.ClassDef)) 
                             for n in node.body)
        
        for n in node.body:
            if isinstance(n, (ast.Import, ast.ImportFrom, ast.FunctionDef, 
                            ast.ClassDef, ast.Pass, ast.Assign)):
                continue
            
            if self._is_main_guard(n):
                continue

            if has_definitions:
                self.ctx.add_finding(
                    "Global Execution", PRINCIPLE_SOC, n.lineno,
                    "Executable code found at top level alongside definitions."
                )
        
        self._visit_statements_with_checks(node.body)

    def _is_main_guard(self, node: ast.AST) -> bool:
        if not isinstance(node, ast.If):
            return False
        if not isinstance(node.test, ast.Compare):
            return False
        try:
            return (isinstance(node.test.left, ast.Name) and 
                   node.test.left.id == "__name__")
        except AttributeError:
            return False

    def _visit_statements_with_checks(self, stmts: List[ast.stmt]):
        terminated = False
        
        for s in stmts:
            if terminated:
                self.ctx.add_finding(
                    "Unreachable Code", PRINCIPLE_YAGNI, 
                    getattr(s, 'lineno', '?'),
                    "Code after return/raise/break is unreachable."
                )
                self.visit(s)
                continue

            if not isinstance(s, ast.Pass):
                h = node_hash(s)
                
                if h in self.ctx.stmt_hash_counts:
                    entry = self.ctx.stmt_hash_counts[h]
                    entry["count"] += 1
                    
                    if entry["count"] == 2:
                        self.ctx.add_finding(
                            "Repeated Logic", PRINCIPLE_DRY,
                            getattr(s, 'lineno', '?'),
                            f"Logic repeated (see line {entry['lineno']})."
                        )
                else:
                    self.ctx.stmt_hash_counts[h] = {
                        "count": 1, 
                        "lineno": getattr(s, "lineno", None)
                    }

            if isinstance(s, (ast.Return, ast.Raise, ast.Break, ast.Continue)):
                terminated = True
            
            self.visit(s)

    def finalize(self):
        if self.ctx.max_depth > self.ctx.thresholds['max_nested_depth']:
            self.ctx.findings.insert(0, {
                "pattern": "Deeply Nested Loops",
                "principle": PRINCIPLE_KISS,
                "lineno": "N/A",
                "message": f"Loop depth {self.ctx.max_depth} detected. Refactor to simplify."
            })

    def get_results(self) -> List[Dict[str, Any]]:
        """Return sorted findings"""
        return sorted(
            self.ctx.findings, 
            key=lambda x: (x.get('lineno') if isinstance(x.get('lineno'), int) else 0)
        )

def analyze_code(code: str, thresholds: Optional[Dict[str, int]] = None) -> List[Dict[str, Any]]:
    if len(code) > MAX_CODE_LENGTH:
        return []
    
    try:
        tree = ast.parse(code)
    except SyntaxError as e:
        return [{
            "pattern": "Syntax Error",
            "principle": PRINCIPLE_COMPILE,
            "lineno": e.lineno,
            "message": str(e)
        }]

    except Exception:
        return []

    analyzer = OptimizedAnalyzer(thresholds)
    analyzer.visit(tree)
    analyzer.finalize()
    
    return analyzer.get_results()