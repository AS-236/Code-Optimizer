import React, { useState, useRef, useMemo } from 'react';
import axios from 'axios';
import Editor from '@monaco-editor/react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import MyLogo from './assets/icon.png';

// --- IMPORTS MUST BE AT THE TOP ---
import {
  Box, Paper, Typography, Button,
  Alert, AlertTitle, CircularProgress, Chip, Stack,
  IconButton, CssBaseline, useMediaQuery,
  Tooltip, Snackbar, Accordion, AccordionSummary, AccordionDetails,
  Divider, Popover, Slider, Tabs, Tab
} from '@mui/material';
import { createTheme, ThemeProvider } from '@mui/material/styles';

// Icons
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import BugReportIcon from '@mui/icons-material/BugReport';
import CodeIcon from '@mui/icons-material/Code';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import AnalyticsIcon from '@mui/icons-material/Analytics';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningIcon from '@mui/icons-material/Warning';
import ErrorIcon from '@mui/icons-material/Error';
import InfoIcon from '@mui/icons-material/Info';
import SettingsIcon from '@mui/icons-material/Settings';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import PsychologyIcon from '@mui/icons-material/Psychology';

// --- DEFINE CONSTANTS AFTER IMPORTS ---
// Replace this with your actual Public Port 8000 URL
const BACKEND_URL = "http://localhost:8000";

const ResizeHandle = ({ direction, mode }) => {
  return (
    <PanelResizeHandle style={{ outline: 'none' }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: direction === 'horizontal' ? '12px' : '100%',
          height: direction === 'horizontal' ? '100%' : '12px',
          cursor: direction === 'horizontal' ? 'col-resize' : 'row-resize',
          bgcolor: 'background.default',
          transition: 'all 0.2s',
          '&:hover': {
            bgcolor: mode === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
          },
          '&:active': {
            bgcolor: 'primary.main',
          }
        }}
      >
        <Box
          sx={{
            width: direction === 'horizontal' ? '2px' : '40px',
            height: direction === 'horizontal' ? '40px' : '2px',
            bgcolor: 'divider',
            borderRadius: 1
          }}
        />
      </Box>
    </PanelResizeHandle>
  );
};

const DEFAULT_THRESHOLDS = {
  max_complexity: 5,
  max_methods: 7,
  max_dots: 2,
  max_args: 4,
  max_nested_depth: 2
};

export default function App() {
  const [code, setCode] = useState(
    `# Example Code for Analysis
def process_data(data):
    results = []
    # Nested loop example
    for i in range(10):
        for j in range(10):
            if i == j:
                results.append(i * j)
    return results
`);
  const [thresholds, setThresholds] = useState(DEFAULT_THRESHOLDS);

  // Results State
  const [results, setResults] = useState(null);
  const [llmFeedback, setLlmFeedback] = useState('');
  const [activeTab, setActiveTab] = useState(0); // 0 = Static, 1 = AI

  // SPLIT LOADING STATES
  const [loadingStatic, setLoadingStatic] = useState(false);
  const [loadingLLM, setLoadingLLM] = useState(false);

  const [error, setError] = useState('');
  const [mode, setMode] = useState('dark');
  const [snack, setSnack] = useState({ open: false, message: '', severity: 'success' });
  const [settingsAnchor, setSettingsAnchor] = useState(null);

  const editorRef = useRef(null);

  const theme = useMemo(() => createTheme({
    palette: {
      mode: mode,
      primary: { main: '#1976d2' },
      secondary: { main: '#d81b60' },
      background: {
        default: mode === 'dark' ? '#0b1020' : '#f4f6fb',
        paper: mode === 'dark' ? '#0f1724' : '#ffffff',
      },
      ai: {
        main: mode === 'dark' ? '#ab47bc' : '#9c27b0',
        bg: mode === 'dark' ? 'rgba(171, 71, 188, 0.08)' : '#f3e5f5'
      }
    },
    typography: {
      fontFamily: 'Inter, Roboto, Helvetica, Arial, sans-serif',
    },
    components: {
      MuiPaper: { styleOverrides: { root: { borderRadius: 0 } } },
      MuiButton: { styleOverrides: { root: { borderRadius: 8, textTransform: 'none' } } },
      MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600, minHeight: 48 } } }
    },
  }), [mode]);

  const isSm = useMediaQuery(theme.breakpoints.down('md'));

  const handleEditorDidMount = (editor) => {
    editorRef.current = editor;
  };

  const handleAnalyze = async () => {
    // 1. Reset States
    setLoadingStatic(true);
    setLoadingLLM(true);
    setError('');
    setResults(null);
    setLlmFeedback('');
    setActiveTab(0); // Show static results first

    try {
      // 2. FETCH STATIC ANALYSIS (Fast)
      // FIX: Used backticks (`) for string interpolation
      const staticResponse = await axios.post(`${BACKEND_URL}/analyze/static`, {
        code: code,
        thresholds: thresholds
      });

      // Update UI with static results immediately
      setResults(staticResponse.data.results || []);
      setLoadingStatic(false); // Stop static loading spinner

      setSnack({
        open: true,
        message: `Static analysis complete`,
        severity: 'info'
      });

      // 3. FETCH AI ANALYSIS (Slow)
      // FIX: Used backticks (`) here too
      const llmResponse = await axios.post(`${BACKEND_URL}/analyze/llm`, {
        code: code,
        thresholds: thresholds
      });

      setLlmFeedback(llmResponse.data.llm_feedback || '');
      setSnack({
        open: true,
        message: `AI Review complete`,
        severity: 'success'
      });

    } catch (err) {
      console.error(err);
      setError('Analysis failed. Check backend connection.');
      setSnack({ open: true, message: 'Analysis failed', severity: 'error' });
      setLoadingStatic(false);
    } finally {
      setLoadingLLM(false);
    }
  };

  const jumpToLine = (lineNumber) => {
    if (!editorRef.current || !lineNumber || lineNumber === 'N/A') return;
    const lineNum = typeof lineNumber === 'string' ? parseInt(lineNumber, 10) : lineNumber;
    if (isNaN(lineNum)) return;

    editorRef.current.revealLineInCenter(lineNum);
    editorRef.current.setPosition({ column: 1, lineNumber: lineNum });
    editorRef.current.focus();
  };

  const getPrincipleConfig = (principle) => {
    const principleMap = {
      'Correctness': { color: 'error', icon: <ErrorIcon fontSize="small" /> },
      'Logic': { color: 'error', icon: <ErrorIcon fontSize="small" /> },
      'Reliability': { color: 'warning', icon: <WarningIcon fontSize="small" /> },
      'Performance': { color: 'warning', icon: <WarningIcon fontSize="small" /> },
      'Simplicity': { color: 'info', icon: <InfoIcon fontSize="small" /> },
      'Redundancy': { color: 'info', icon: <ContentCopyIcon fontSize="small" /> },
      'Modularity': { color: 'info', icon: <AnalyticsIcon fontSize="small" /> },
      'Coupling': { color: 'warning', icon: <WarningIcon fontSize="small" /> },
      'Syntax': { color: 'error', icon: <BugReportIcon fontSize="small" /> },
      'Necessity': { color: 'success', icon: <CheckCircleIcon fontSize="small" /> },
      'Organization': { color: 'info', icon: <InfoIcon fontSize="small" /> },
    };
    // Handle composite keys like "Simplicity / Maintainability"
    const primaryKey = principle.split(' / ')[0];
    return principleMap[principle] || principleMap[primaryKey] || { color: 'default', icon: <InfoIcon fontSize="small" /> };
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setSnack({ open: true, message: 'Code copied', severity: 'success' });
    } catch (e) {
      setSnack({ open: true, message: 'Copy failed', severity: 'error' });
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'code.py';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const thresholdConfigs = [
    { key: 'max_complexity', label: 'Max Complexity', min: 1, max: 20 },
    { key: 'max_methods', label: 'Max Methods', min: 1, max: 20 },
    { key: 'max_dots', label: 'Max Dot Chain', min: 1, max: 10 },
    { key: 'max_args', label: 'Max Arguments', min: 1, max: 10 },
    { key: 'max_nested_depth', label: 'Max Nesting', min: 1, max: 10 },
  ];

  // Determine global loading state (if either is loading)
  const isAnalyzing = loadingStatic || loadingLLM;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box sx={{ height: '100vh', width: '100vw', display: 'flex', flexDirection: 'column', bgcolor: 'background.default', overflow: 'hidden' }}>

        {/* Topbar */}
        <Paper square elevation={1} sx={{ px: 3, py: 1.5, display: 'flex', alignItems: 'center', gap: 2, zIndex: 10 }}>
          <img src={MyLogo} style={{ height: '32px', width: 'auto' }} alt="Logo" />
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h6" fontWeight={700}>CodeAnalyser <Typography component="span" color="text.secondary">Analysis Studio for Python</Typography></Typography>
          </Box>
          <Tooltip title="Analysis Settings">
            <IconButton onClick={(e) => setSettingsAnchor(e.currentTarget)} color="inherit"><SettingsIcon /></IconButton>
          </Tooltip>
          <Tooltip title="Toggle Theme">
            <IconButton onClick={() => setMode(mode === 'light' ? 'dark' : 'light')} color="inherit">
              {mode === 'light' ? <DarkModeIcon /> : <LightModeIcon />}
            </IconButton>
          </Tooltip>
          <Button startIcon={<ContentCopyIcon />} onClick={handleCopyCode} sx={{ ml: 1 }}>Copy</Button>
          <Button startIcon={<FileDownloadIcon />} onClick={handleDownload} sx={{ ml: 1 }}>Download</Button>
        </Paper>

        {/* Settings Popover */}
        <Popover
          open={Boolean(settingsAnchor)}
          anchorEl={settingsAnchor}
          onClose={() => setSettingsAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <Box sx={{ p: 3, width: 350 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>Analysis Thresholds</Typography>
            <Stack spacing={3}>
              {thresholdConfigs.map(config => (
                <Box key={config.key}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2">{config.label}</Typography>
                    <Chip label={thresholds[config.key]} size="small" color="primary" />
                  </Box>
                  <Slider
                    value={thresholds[config.key]}
                    onChange={(e, val) => setThresholds(prev => ({ ...prev, [config.key]: val }))}
                    min={config.min}
                    max={config.max}
                    size="small"
                  />
                </Box>
              ))}
            </Stack>
            <Button variant="contained" fullWidth sx={{ mt: 3 }} onClick={() => setSettingsAnchor(null)}>Apply</Button>
          </Box>
        </Popover>

        {/* Main Content */}
        <Box sx={{ flexGrow: 1, width: '100%', overflow: 'hidden', position: 'relative' }}>
          <PanelGroup direction={isSm ? "vertical" : "horizontal"} style={{ width: '100%', height: '100%' }}>

            {/* Left Panel: Editor */}
            <Panel defaultSize={50} minSize={20}>
              <Paper square sx={{ height: '100%', display: 'flex', flexDirection: 'column', borderRight: 1, borderColor: 'divider' }}>
                <Box sx={{ p: 1, borderBottom: 1, borderColor: 'divider', display: 'flex', alignItems: 'center', bgcolor: 'background.paper' }}>
                  <Button
                    variant="contained"
                    size="small"
                    // Show spinner if ANY analysis is happening
                    startIcon={isAnalyzing ? <CircularProgress size={16} color="inherit" /> : <PlayArrowIcon />}
                    onClick={handleAnalyze}
                    disabled={isAnalyzing}
                  >
                    {isAnalyzing ? 'Analyzing...' : 'Analyze Code'}
                  </Button>

                  {loadingStatic && <Typography variant="caption" sx={{ ml: 2, color: 'text.secondary' }}>Checking syntax...</Typography>}
                  {!loadingStatic && loadingLLM && <Typography variant="caption" sx={{ ml: 2, color: 'secondary.main' }}>Running AI review...</Typography>}

                </Box>
                <Box sx={{ flexGrow: 1 }}>
                  <Editor
                    height="100%"
                    defaultLanguage="python"
                    theme={mode === 'dark' ? 'vs-dark' : 'light'}
                    value={code}
                    onChange={(val) => setCode(val)}
                    onMount={handleEditorDidMount}
                    options={{ minimap: { enabled: false }, fontSize: 14, automaticLayout: true, padding: { top: 12 } }}
                  />
                </Box>
              </Paper>
            </Panel>

            <ResizeHandle direction={isSm ? "vertical" : "horizontal"} mode={mode} />

            {/* Right Panel: Results */}
            <Panel defaultSize={50} minSize={20}>
              <Paper square sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: 'background.paper' }}>

                {/* Header */}
                <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 2 }}>
                  <AnalyticsIcon color="primary" />
                  <Typography variant="h6" fontSize="1rem">Analysis Report</Typography>
                </Box>

                {/* TABS */}
                <Tabs
                  value={activeTab}
                  onChange={(e, v) => setActiveTab(v)}
                  variant="fullWidth"
                  indicatorColor="primary"
                  textColor="primary"
                  sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}
                >
                  <Tab
                    icon={loadingStatic ? <CircularProgress size={12} /> : <BugReportIcon fontSize="small" />}
                    iconPosition="start"
                    label={`Static Analysis ${results ? `(${results.length})` : ''}`}
                  />
                  <Tab
                    icon={loadingLLM ? <CircularProgress size={12} color="secondary" /> : <AutoAwesomeIcon fontSize="small" />}
                    iconPosition="start"
                    label="AI Review"
                    sx={{ color: theme.palette.ai.main }}
                  />
                </Tabs>

                {/* Content Area */}
                <Box sx={{ flexGrow: 1, overflowY: 'auto', bgcolor: mode === 'dark' ? '#071026' : '#fbfdff', p: 0 }}>

                  {error && <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>}

                  {/* Empty State */}
                  {!loadingStatic && !results && !error && (
                    <Box sx={{ textAlign: 'center', color: 'text.secondary', mt: 8, opacity: 0.6 }}>
                      <Typography variant="body2">Run analysis to see results</Typography>
                    </Box>
                  )}

                  {/* TAB 1: Static Analysis List */}
                  {activeTab === 0 && (
                    <Box sx={{ p: 2 }}>
                      {loadingStatic && (
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', mt: 4 }}>
                          <CircularProgress size={30} />
                          <Typography variant="caption" sx={{ mt: 1 }}>Scanning code structure...</Typography>
                        </Box>
                      )}

                      {!loadingStatic && results && results.length === 0 && (
                        <Alert severity="success" variant="outlined" icon={<CheckCircleIcon />}>
                          <AlertTitle>Clean Code</AlertTitle>
                          No static issues found based on current thresholds.
                        </Alert>
                      )}

                      {!loadingStatic && results && results.length > 0 && (
                        <Stack spacing={1}>
                          {results.map((issue, index) => {
                            const config = getPrincipleConfig(issue.principle);
                            return (
                              <Accordion key={index} disableGutters sx={{ border: 1, borderColor: 'divider', borderRadius: 1, '&:before': { display: 'none' } }}>
                                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%', pr: 1 }}>
                                    <Chip label={issue.principle} size="small" color={config.color} icon={config.icon} sx={{ height: 24, fontSize: '0.7rem' }} />
                                    <Typography variant="body2" fontWeight={600} sx={{ flexGrow: 1 }}>{issue.pattern}</Typography>
                                    {issue.lineno !== 'N/A' && <Typography variant="caption" color="text.secondary">Ln {issue.lineno}</Typography>}
                                  </Box>
                                </AccordionSummary>
                                <AccordionDetails sx={{ bgcolor: 'action.hover' }}>
                                  <Typography variant="body2" paragraph>{issue.message}</Typography>
                                  {issue.lineno !== 'N/A' && (
                                    <Button size="small" variant="outlined" onClick={() => jumpToLine(issue.lineno)}>Jump to Line {issue.lineno}</Button>
                                  )}
                                </AccordionDetails>
                              </Accordion>
                            );
                          })}
                        </Stack>
                      )}
                    </Box>
                  )}

                  {/* TAB 2: AI Review */}
                  {activeTab === 1 && (
                    <Box sx={{ p: 3 }}>
                      {loadingLLM ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', mt: 4 }}>
                          <CircularProgress size={30} color="secondary" />
                          <Typography variant="caption" sx={{ mt: 1 }}>Generating AI insights...</Typography>
                        </Box>
                      ) : (
                        llmFeedback ? (
                          <Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, color: theme.palette.ai.main }}>
                              <PsychologyIcon />
                              <Typography variant="h6" fontSize="1rem" fontWeight={600}>AI Insights</Typography>
                            </Box>
                            <Paper variant="outlined" sx={{ p: 2, bgcolor: theme.palette.ai.bg, borderColor: theme.palette.ai.main }}>
                              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace', lineHeight: 1.6 }}>
                                {llmFeedback}
                              </Typography>
                            </Paper>
                          </Box>
                        ) : (
                          results && <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 4 }}>
                            No AI feedback available.
                          </Typography>
                        ))}
                    </Box>
                  )}

                </Box>
              </Paper>
            </Panel>
          </PanelGroup>
        </Box>
        <Snackbar open={snack.open} autoHideDuration={3000} onClose={() => setSnack(s => ({ ...s, open: false }))} message={snack.message} />
      </Box>
    </ThemeProvider>
  );
}