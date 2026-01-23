import { useState, useEffect } from 'react';
import { 
  Plus, 
  Trash2, 
  Copy, 
  Play, 
  Search, 
  Download,
  Upload,
  Terminal,
  Check,
  X
} from 'lucide-react';
import {
  GetEnvSchemes,
  SaveEnvScheme,
  DeleteEnvScheme,
  DuplicateEnvScheme,
  ApplyEnvScheme,
  ExportSchemes,
  ExportScheme,
  ImportSchemes,
  ImportSchemeData,
  WriteToShellConfig,
  ReloadCurrentScheme,
  GetAppliedScheme,
  SaveFileToPath,
  SaveFileDialog,
} from '../wailsjs/go/main/App';
import { WindowMinimise, Quit } from '../wailsjs/runtime/runtime';
import type { EnvVar } from './types';
import { main } from '../wailsjs/go/models';

function App() {
  const [schemes, setSchemes] = useState<Record<string, Record<string, string>>>({});
  const [selectedScheme, setSelectedScheme] = useState<string>('');
  const [appliedScheme, setAppliedScheme] = useState<string>('');
  const [newSchemeName, setNewSchemeName] = useState('');
  const [editingVar, setEditingVar] = useState<{ key: string; value: string } | null>(null);
  const [newVarKey, setNewVarKey] = useState('');
  const [newVarValue, setNewVarValue] = useState('');
  const [showNewVarInput, setShowNewVarInput] = useState(false);
  const [message, setMessage] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [showDuplicateDialog, setShowDuplicateDialog] = useState(false);
  const [duplicatingScheme, setDuplicatingScheme] = useState<string>('');
  const [duplicateNewName, setDuplicateNewName] = useState('');
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [importFileContent, setImportFileContent] = useState<string>('');
  const [importNewName, setImportNewName] = useState('');
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [exportFilePath, setExportFilePath] = useState('');
  const [exportingScheme, setExportingScheme] = useState<string>('');

  useEffect(() => {
    loadSchemes();
  }, []);

  const showMessage = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(''), 3000);
  };

  const loadSchemes = async () => {
    try {
      const schemesData = await GetEnvSchemes();
      setSchemes(schemesData);
      const schemeNames = Object.keys(schemesData);
      if (schemeNames.length > 0 && !selectedScheme) {
        setSelectedScheme(schemeNames[0]);
      }
      // Load the previously applied scheme
      const applied = await GetAppliedScheme();
      if (applied && schemesData[applied]) {
        setAppliedScheme(applied);
      }
    } catch (err) {
      showMessage('Failed to load schemes');
    }
  };

  // Get current scheme's environment variables
  const currentSchemeVars = selectedScheme ? schemes[selectedScheme] || {} : {};
  const envVars: EnvVar[] = Object.entries(currentSchemeVars).map(([key, value]) => ({ key, value }));

  // Filter environment variables by search keyword within current scheme
  const filteredEnvVars = envVars.filter(env =>
    env.key.toLowerCase().includes(searchKeyword.toLowerCase()) ||
    env.value.toLowerCase().includes(searchKeyword.toLowerCase())
  );

  const handleSetEnvVar = async (key: string, value: string) => {
    try {
      const updatedSchemes = { ...schemes };
      if (!updatedSchemes[selectedScheme]) {
        updatedSchemes[selectedScheme] = {};
      }
      updatedSchemes[selectedScheme][key] = value;
      setSchemes(updatedSchemes);
      await SaveEnvScheme(selectedScheme, updatedSchemes[selectedScheme]);
      await ReloadCurrentScheme(selectedScheme);
      if (appliedScheme === selectedScheme) {
        await ApplyEnvScheme(selectedScheme);
      }
      showMessage(`Set ${key}`);
      loadSchemes();
    } catch (err) {
      showMessage('Failed to set variable');
    }
  };

  const handleDeleteEnvVar = async (key: string) => {
    try {
      const updatedSchemes = { ...schemes };
      if (updatedSchemes[selectedScheme]) {
        delete updatedSchemes[selectedScheme][key];
        setSchemes(updatedSchemes);
        await SaveEnvScheme(selectedScheme, updatedSchemes[selectedScheme]);
        await ReloadCurrentScheme(selectedScheme);
        if (appliedScheme === selectedScheme) {
          await ApplyEnvScheme(selectedScheme);
        }
        showMessage(`Deleted ${key}`);
        loadSchemes();
      }
    } catch (err) {
      showMessage('Failed to delete');
    }
  };

  const handleSaveScheme = async () => {
    if (!newSchemeName.trim()) {
      showMessage('Please enter scheme name');
      return;
    }
    try {
      await SaveEnvScheme(newSchemeName, {});
      showMessage(`Saved scheme: ${newSchemeName}`);
      setNewSchemeName('');
      loadSchemes();
      setSelectedScheme(newSchemeName);
    } catch (err) {
      showMessage('Failed to save scheme');
    }
  };

  const handleDeleteScheme = async (name: string) => {
    try {
      await DeleteEnvScheme(name);
      showMessage(`Deleted scheme: ${name}`);
      loadSchemes();
      if (selectedScheme === name) {
        setSelectedScheme('');
      }
    } catch (err) {
      showMessage('Failed to delete scheme');
    }
  };

  const handleDuplicateSchemeClick = (name: string) => {
    setDuplicatingScheme(name);
    setDuplicateNewName(name + '_copy');
    setShowDuplicateDialog(true);
  };

  const handleConfirmDuplicate = async () => {
    if (!duplicateNewName.trim()) {
      showMessage('Please enter new scheme name');
      return;
    }
    try {
      await DuplicateEnvScheme(duplicatingScheme, duplicateNewName);
      showMessage(`Duplicated as: ${duplicateNewName}`);
      setShowDuplicateDialog(false);
      setDuplicatingScheme('');
      setDuplicateNewName('');
      loadSchemes();
    } catch (err) {
      showMessage('Failed to duplicate scheme');
    }
  };

  const handleApplyScheme = async (name: string) => {
    try {
      // Apply to current process
      const schemeVars = schemes[name];
      if (schemeVars) {
        await ApplyEnvScheme(name);
        await WriteToShellConfig(name, schemeVars);
      }
      setAppliedScheme(name);
      setSelectedScheme(name);
      showMessage(`Applied ${name}`);
      loadSchemes();
    } catch (err) {
      showMessage('Failed to apply scheme');
    }
  };

  const handleExport = async () => {
    if (!selectedScheme) {
      showMessage('Please select a scheme first');
      return;
    }
    try {
      const filePath = await SaveFileDialog(
        main.DialogOptions.createFrom({
          DefaultFilename: `${selectedScheme}.json`,
          Title: 'Export Scheme',
          Filters: [{ DisplayName: 'JSON Files', Pattern: '*.json' }],
        })
      );
      if (!filePath) return; // User cancelled

      const json = await ExportScheme(selectedScheme);
      await SaveFileToPath(filePath, json);
      showMessage(`Exported ${selectedScheme}`);
    } catch (err) {
      showMessage('Failed to export');
    }
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setImportFileContent(text);
      setImportNewName(file.name.replace('.json', ''));
      setShowImportDialog(true);
    } catch (err) {
      showMessage('Failed to read file');
    }
  };

  const handleConfirmImport = async () => {
    try {
      await ImportSchemeData(importFileContent, importNewName);
      showMessage(`Imported ${importNewName}`);
      setShowImportDialog(false);
      setImportFileContent('');
      setImportNewName('');
      loadSchemes();
      setSelectedScheme(importNewName);
    } catch (err) {
      showMessage('Failed to import');
    }
  };
  const handleAddNewVar = async () => {
    if (!newVarKey.trim()) {
      showMessage('Please enter variable name');
      return;
    }
    try {
      const updatedSchemes = { ...schemes };
      if (!updatedSchemes[selectedScheme]) {
        updatedSchemes[selectedScheme] = {};
      }
      updatedSchemes[selectedScheme][newVarKey] = newVarValue;
      setSchemes(updatedSchemes);
      await SaveEnvScheme(selectedScheme, updatedSchemes[selectedScheme]);
      await ReloadCurrentScheme(selectedScheme);
      if (appliedScheme === selectedScheme) {
        await ApplyEnvScheme(selectedScheme);
      }
      showMessage(`Added ${newVarKey}`);
      setNewVarKey('');
      setNewVarValue('');
      setShowNewVarInput(false);
      loadSchemes();
    } catch (err) {
      showMessage('Failed to add');
    }
  };

  return (
    <div className="flex h-screen w-full text-slate-900 font-sans selection:bg-blue-100 selection:text-blue-900 overflow-hidden bg-transparent">
      {/* Main Window Container with rounded corners */}
      <div className="flex flex-col h-full w-full bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200/50">
        {/* Custom Title Bar - macOS Style */}
        <div 
          className="h-11 bg-white/90 backdrop-blur-2xl border-b border-slate-200/60 flex items-center justify-between pl-20 pr-4 shadow-sm rounded-t-2xl"
          style={{ '--wails-draggable': 'drag' } as any}
        >
          {/* Left side - macOS traffic lights area */}
          <div className="absolute left-6 top-1/2 -translate-y-1/2 flex items-center gap-2" style={{ '--wails-draggable': 'no-drag' } as any}>
            <button
              onClick={() => Quit()}
              className="w-3 h-3 rounded-full bg-red-500 hover:bg-red-600 transition-colors shadow-sm"
              title="Close"
            />
            <button
              onClick={() => WindowMinimise()}
              className="w-3 h-3 rounded-full bg-yellow-500 hover:bg-yellow-600 transition-colors shadow-sm"
              title="Minimize"
            />
            <button
              className="w-3 h-3 rounded-full bg-green-500 hover:bg-green-600 transition-colors shadow-sm opacity-50 cursor-not-allowed"
              title="Maximize (not supported)"
              disabled
            />
          </div>
          
          {/* Center - App Title */}
          <div className="flex-1 flex items-center justify-center">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 bg-gradient-to-br from-blue-600 to-cyan-600 rounded-md flex items-center justify-center text-white shadow-sm">
                <Terminal size={14} />
              </div>
              <span className="font-semibold text-sm text-slate-700 select-none">SwitchEnvs</span>
            </div>
          </div>
          
          {/* Right side - placeholder for symmetry */}
          <div className="w-20"></div>
        </div>

        {/* Content Area */}
        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar */}
          <aside className="w-72 bg-white/60 backdrop-blur-2xl border-r border-slate-200/50 flex flex-col shadow-sm z-10">
          {/* Header */}
          <div className="p-5 border-b border-slate-100/50 flex items-center gap-3">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white shadow-sm">
                  <Terminal size={18} />
              </div>
              <h1 className="font-bold text-xl tracking-tight text-slate-800">SwitchEnvs</h1>
          </div>
  
          {/* Scheme List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-1">
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 px-3 mt-2">Schemes</div>
              {Object.keys(schemes).map((name) => (
                  <div
                      key={name}
                      onClick={() => setSelectedScheme(name)}
                      className={`
                          group flex items-center justify-between px-3 py-2.5 rounded-lg cursor-pointer transition-all duration-200
                          ${selectedScheme === name 
                              ? 'bg-blue-50 text-blue-700 border border-blue-100 shadow-sm' 
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'}
                      `}
                  >
                      <div className="flex items-center gap-3 overflow-hidden">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${appliedScheme === name ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.4)]' : 'bg-slate-300'}`}></span>
                          <span className="truncate font-medium text-sm">{name}</span>
                      </div>
                      
                      {/* Hover Actions */}
                      <div className={`flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity ${selectedScheme === name ? 'opacity-100' : ''}`}>
                           <button 
                              onClick={(e) => { e.stopPropagation(); handleApplyScheme(name); }}
                              className="p-1.5 hover:bg-white hover:text-green-600 rounded-md transition-colors hover:shadow-sm"
                              title="Apply this scheme"
                          >
                              <Play size={14} />
                          </button>
                          <button 
                              onClick={(e) => { e.stopPropagation(); handleDuplicateSchemeClick(name); }}
                              className="p-1.5 hover:bg-white hover:text-blue-600 rounded-md transition-colors hover:shadow-sm"
                              title="Duplicate"
                          >
                              <Copy size={14} />
                          </button>
                          <button 
                              onClick={(e) => { e.stopPropagation(); handleDeleteScheme(name); }}
                              className="p-1.5 hover:bg-white hover:text-red-500 rounded-md transition-colors hover:shadow-sm"
                              title="Delete"
                          >
                              <Trash2 size={14} />
                          </button>
                      </div>
                  </div>
              ))}
              
               {Object.keys(schemes).length === 0 && (
                  <div className="text-center py-8 text-slate-400 text-sm">
                      No schemes yet, please create one
                  </div>
              )}
          </div>
  
          {/* New Scheme Input */}
          <div className="p-4 border-t border-slate-100/50 bg-transparent">
              <div className="flex items-center gap-2 bg-white/50 border border-slate-200/60 rounded-lg px-3 py-2 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 transition-all shadow-sm">
                  <input
                      type="text"
                      placeholder="New scheme name..."
                      className="flex-1 bg-transparent border-none outline-none text-sm min-w-0"
                      value={newSchemeName}
                      onChange={(e) => setNewSchemeName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSaveScheme()}
                  />
                  <button 
                      onClick={handleSaveScheme}
                      className="p-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                      disabled={!newSchemeName.trim()}
                  >
                      <Plus size={16} />
                  </button>
              </div>
          </div>
      </aside>
  
          {/* Main Content */}
          <main className="flex-1 flex flex-col overflow-hidden bg-white">
          {/* Top Bar */}
          <header className="h-16 border-b border-slate-200 bg-white px-6 flex items-center justify-between shadow-sm z-10">
              <div className="flex items-center gap-4">
                   <h2 className="text-lg font-bold text-slate-800 tracking-tight">
                      {selectedScheme || 'No scheme selected'}
                   </h2>
                   {appliedScheme === selectedScheme && selectedScheme && (
                       <span className="px-2.5 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-bold border border-green-200 flex items-center gap-1.5">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                          </span>
                          Currently Active
                       </span>
                   )}
              </div>
              
              <div className="flex items-center gap-3">
                   <button 
                      onClick={handleExport}
                      className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors border border-transparent hover:border-slate-200"
                   >
                      <Download size={16} />
                      Export
                   </button>
                   <label className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-slate-200">
                      <Upload size={16} />
                      Import
                      <input type="file" accept=".json" onChange={handleImport} className="hidden" />
                   </label>
              </div>
          </header>
  
          {/* Toolbar */}
          <div className="px-6 py-4 flex items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                      type="text"
                      placeholder="Search environment variables..."
                      value={searchKeyword}
                      onChange={(e) => setSearchKeyword(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all shadow-sm"
                  />
              </div>
              <button 
                  onClick={() => setShowNewVarInput(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium shadow-sm transition-all hover:shadow-md active:scale-95"
              >
                  <Plus size={18} />
                  Add Variable
              </button>
          </div>
  
          {/* Content Area */}
          <div className="flex-1 overflow-y-auto px-6 pb-6">
              {/* Add New Var Form */}
              {showNewVarInput && (
                  <div className="mb-4 p-4 bg-white/60 backdrop-blur-xl border border-blue-200/60 rounded-xl shadow-sm animate-in fade-in slide-in-from-top-2">
                      <div className="flex items-center gap-3">
                           <input
                              type="text"
                              placeholder="Variable name (KEY)"
                              value={newVarKey}
                              onChange={(e) => setNewVarKey(e.target.value)}
                              className="flex-1 px-3 py-2 bg-white/50 border border-slate-200/60 rounded-lg text-sm focus:outline-none focus:border-blue-500 transition-colors font-mono"
                              autoFocus
                          />
                          <span className="text-slate-400 font-bold">=</span>
                           <input
                              type="text"
                              placeholder="Variable value (VALUE)"
                              value={newVarValue}
                              onChange={(e) => setNewVarValue(e.target.value)}
                              className="flex-1 px-3 py-2 bg-white/50 border border-slate-200/60 rounded-lg text-sm focus:outline-none focus:border-blue-500 transition-colors font-mono"
                          />
                          <button 
                              onClick={handleAddNewVar}
                              className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                          >
                              <Check size={18} />
                          </button>
                          <button 
                              onClick={() => setShowNewVarInput(false)}
                              className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors"
                          >
                              <X size={18} />
                          </button>
                      </div>
                  </div>
              )}
  
              {/* Variable List */}
              <div className="bg-white/60 backdrop-blur-xl rounded-xl border border-slate-200/60 shadow-sm overflow-hidden">
                  <div className="grid grid-cols-12 gap-4 px-6 py-3 bg-slate-50/30 border-b border-slate-200/60 text-xs font-bold text-slate-500 uppercase tracking-wider">
                      <div className="col-span-4">Key</div>
                      <div className="col-span-7">Value</div>
                      <div className="col-span-1 text-right">Actions</div>
                  </div>
                  
                  <div className="divide-y divide-slate-100">
                      {filteredEnvVars.map((env) => (
                          <div key={env.key} className="group grid grid-cols-12 gap-4 px-6 py-3.5 items-center hover:bg-slate-50 transition-colors text-sm">
                               {editingVar?.key === env.key ? (
                                  <>
                                      <div className="col-span-4 font-mono text-slate-700 font-medium">{env.key}</div>
                                      <div className="col-span-7 flex gap-2">
                                          <input
                                              className="w-full px-2 py-1 bg-white/50 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-100 font-mono text-slate-600"
                                              value={editingVar.value}
                                              onChange={(e) => setEditingVar({ ...editingVar, value: e.target.value })}
                                              autoFocus
                                              onKeyDown={(e) => e.key === 'Enter' && handleSetEnvVar(env.key, editingVar.value)}
                                          />
                                      </div>
                                      <div className="col-span-1 flex justify-end gap-1">
                                          <button 
                                              onClick={() => { handleSetEnvVar(env.key, editingVar.value); setEditingVar(null); }}
                                              className="p-1 text-green-600 hover:bg-green-50 rounded"
                                          >
                                              <Check size={16} />
                                          </button>
                                          <button 
                                              onClick={() => setEditingVar(null)}
                                              className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                                          >
                                              <X size={16} />
                                          </button>
                                      </div>
                                  </>
                               ) : (
                                  <>
                                      <div className="col-span-4 font-mono font-medium text-slate-700 truncate select-all" title={env.key}>{env.key}</div>
                                      <div 
                                          className="col-span-7 font-mono text-slate-600 truncate cursor-text select-all" 
                                          title={env.value}
                                          onClick={() => setEditingVar({ key: env.key, value: env.value })}
                                      >
                                          {env.value}
                                      </div>
                                      <div className="col-span-1 flex justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                                          <button 
                                              onClick={() => handleDeleteEnvVar(env.key)}
                                              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors"
                                              title="Delete variable"
                                          >
                                              <Trash2 size={16} />
                                          </button>
                                      </div>
                                  </>
                               )}
                          </div>
                      ))}
                      
                      {filteredEnvVars.length === 0 && (
                          <div className="py-12 text-center text-slate-400">
                              {searchKeyword ? 'No matching variables found' : 'No environment variables'}
                          </div>
                      )}
                  </div>
              </div>
          </div>
      </main>
        </div> {/* End Content Area */}
      </div> {/* End Main Window Container */}
  
      {/* Modals & Toasts */}
      {showDuplicateDialog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 backdrop-blur-sm">
              <div className="bg-white rounded-xl shadow-2xl border border-slate-100 p-6 w-96 animate-in zoom-in-95 duration-200">
                  <h3 className="text-lg font-bold text-slate-800 mb-2">Duplicate Scheme</h3>
                  <p className="text-slate-500 text-sm mb-4">
                      Duplicate scheme <span className="font-medium text-slate-700 bg-slate-100 px-1 rounded">{duplicatingScheme}</span> as:
                  </p>
                  <input
                      type="text"
                      value={duplicateNewName}
                      onChange={(e) => setDuplicateNewName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg mb-6 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      autoFocus
                      onKeyDown={(e) => e.key === 'Enter' && handleConfirmDuplicate()}
                  />
                  <div className="flex justify-end gap-3">
                      <button 
                          onClick={() => setShowDuplicateDialog(false)}
                          className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                          Cancel
                      </button>
                      <button 
                          onClick={handleConfirmDuplicate}
                          className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-sm"
                      >
                          Confirm
                      </button>
                  </div>
              </div>
          </div>
      )}

      {showImportDialog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 backdrop-blur-sm">
              <div className="bg-white rounded-xl shadow-2xl border border-slate-100 p-6 w-96 animate-in zoom-in-95 duration-200">
                  <h3 className="text-lg font-bold text-slate-800 mb-2">Import Scheme</h3>
                  <p className="text-slate-500 text-sm mb-4">
                      Enter a name for the imported scheme:
                  </p>
                  <input
                      type="text"
                      value={importNewName}
                      onChange={(e) => setImportNewName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg mb-6 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      autoFocus
                      onKeyDown={(e) => e.key === 'Enter' && handleConfirmImport()}
                  />
                  <div className="flex justify-end gap-3">
                      <button
                          onClick={() => {
                              setShowImportDialog(false);
                              setImportFileContent('');
                              setImportNewName('');
                          }}
                          className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                          Cancel
                      </button>
                      <button
                          onClick={handleConfirmImport}
                          className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-sm"
                      >
                          Import
                      </button>
                  </div>
              </div>
          </div>
      )}

      {message && (
          <div className="fixed bottom-6 right-6 z-50 bg-slate-800/90 backdrop-blur text-white px-4 py-3 rounded-lg shadow-xl text-sm font-medium animate-in slide-in-from-bottom-5 fade-in duration-300 flex items-center gap-2 border border-slate-700/50">
              <div className="w-2 h-2 rounded-full bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.5)]"></div>
              {message}
          </div>
      )}
    </div>
  );
}

export default App;
