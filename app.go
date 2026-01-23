package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/user"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// App struct
type App struct {
	ctx context.Context
}

// SchemeData represents a single environment scheme
type SchemeData map[string]string

// AllSchemes represents all saved schemes
type AllSchemes struct {
	Schemes map[string]SchemeData `json:"schemes"`
}

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{}
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}

// GetEnvVars returns all environment variables from ~/.switch_env
func (a *App) GetEnvVars() (map[string]string, error) {
	usr, err := user.Current()
	if err != nil {
		return nil, err
	}

	switchEnvPath := filepath.Join(usr.HomeDir, ".switch_env")

	data, err := os.ReadFile(switchEnvPath)
	if err != nil {
		if os.IsNotExist(err) {
			return make(map[string]string), nil
		}
		return nil, err
	}

	envVars := make(map[string]string)
	lines := strings.Split(string(data), "\n")
	for _, line := range lines {
		line = strings.TrimSpace(line)
		// Skip empty lines and comments
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		// Parse "export KEY=value" format
		if strings.HasPrefix(line, "export ") {
			line = strings.TrimPrefix(line, "export ")
			parts := strings.SplitN(line, "=", 2)
			if len(parts) == 2 {
				key := strings.TrimSpace(parts[0])
				value := strings.TrimSpace(parts[1])
				// Remove surrounding quotes if present
				if strings.HasPrefix(value, "\"") && strings.HasSuffix(value, "\"") {
					value = value[1 : len(value)-1]
				}
				if strings.HasPrefix(value, "'") && strings.HasSuffix(value, "'") {
					value = value[1 : len(value)-1]
				}
				envVars[key] = value
			}
		}
	}

	return envVars, nil
}

// SetEnvVar sets a single environment variable (current process only)
func (a *App) SetEnvVar(key, value string) error {
	os.Setenv(key, value)
	return nil
}

// AddEnvVarToSwitchEnv adds or updates an environment variable in ~/.switch_env
func (a *App) AddEnvVarToSwitchEnv(key, value string) error {
	usr, err := user.Current()
	if err != nil {
		return err
	}

	switchEnvPath := filepath.Join(usr.HomeDir, ".switch_env")

	// Read existing content
	var content string
	existingData, err := os.ReadFile(switchEnvPath)
	if err == nil {
		content = string(existingData)
	} else if !os.IsNotExist(err) {
		return err
	}

	// Check if key already exists and update it
	lines := strings.Split(content, "\n")
	var newLines []string

	for _, line := range lines {
		// Skip lines that define this key
		if strings.HasPrefix(line, "export "+key+"=") {
			continue
		}
		newLines = append(newLines, line)
	}

	// Add the new/updated key at the end
	newLines = append(newLines, fmt.Sprintf("export %s=\"%s\"", key, value))

	newContent := strings.Join(newLines, "\n")
	// Ensure file ends with newline
	if !strings.HasSuffix(newContent, "\n") {
		newContent += "\n"
	}

	return os.WriteFile(switchEnvPath, []byte(newContent), 0644)
}

// DeleteEnvVar deletes a single environment variable (current process only)
func (a *App) DeleteEnvVar(key string) error {
	os.Unsetenv(key)
	return nil
}

// DeleteEnvVarFromSwitchEnv removes an environment variable from ~/.switch_env
func (a *App) DeleteEnvVarFromSwitchEnv(key string) error {
	usr, err := user.Current()
	if err != nil {
		return err
	}

	switchEnvPath := filepath.Join(usr.HomeDir, ".switch_env")

	existingData, err := os.ReadFile(switchEnvPath)
	if err != nil {
		return err
	}

	lines := strings.Split(string(existingData), "\n")
	var newLines []string

	for _, line := range lines {
		// Skip lines that define this key
		if strings.HasPrefix(line, "export "+key+"=") {
			continue
		}
		newLines = append(newLines, line)
	}

	newContent := strings.Join(newLines, "\n")
	return os.WriteFile(switchEnvPath, []byte(newContent), 0644)
}

// GetConfigDir returns the config directory path
func getConfigDir() (string, error) {
	usr, err := user.Current()
	if err != nil {
		return "", err
	}
	configDir := filepath.Join(usr.HomeDir, ".switchenvs")
	if err := os.MkdirAll(configDir, 0755); err != nil {
		return "", err
	}
	return configDir, nil
}

// GetSchemesFilePath returns the path to the schemes JSON file
func GetSchemesFilePath() (string, error) {
	configDir, err := getConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(configDir, "schemes.json"), nil
}

// GetAppliedSchemeFilePath returns the path to the applied scheme file
func GetAppliedSchemeFilePath() (string, error) {
	configDir, err := getConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(configDir, "applied_scheme.json"), nil
}

// GetAppliedScheme returns the name of the currently applied scheme
func (a *App) GetAppliedScheme() (string, error) {
	filePath, err := GetAppliedSchemeFilePath()
	if err != nil {
		return "", err
	}

	data, err := os.ReadFile(filePath)
	if err != nil {
		if os.IsNotExist(err) {
			return "", nil
		}
		return "", err
	}

	var result struct {
		SchemeName string `json:"schemeName"`
	}
	if err := json.Unmarshal(data, &result); err != nil {
		return "", err
	}

	return result.SchemeName, nil
}

// SetAppliedScheme saves the name of the currently applied scheme
func (a *App) SetAppliedScheme(name string) error {
	filePath, err := GetAppliedSchemeFilePath()
	if err != nil {
		return err
	}

	var data []byte
	if name == "" {
		// Clear the applied scheme
		data = []byte("{}")
	} else {
		result := struct {
			SchemeName string `json:"schemeName"`
		}{
			SchemeName: name,
		}
		var err error
		data, err = json.Marshal(result)
		if err != nil {
			return err
		}
	}

	return os.WriteFile(filePath, data, 0644)
}

// LoadSchemes loads all saved schemes from file
func LoadSchemes() (*AllSchemes, error) {
	filePath, err := GetSchemesFilePath()
	if err != nil {
		return nil, err
	}

	data, err := os.ReadFile(filePath)
	if err != nil {
		if os.IsNotExist(err) {
			// Return empty schemes if file doesn't exist
			return &AllSchemes{
				Schemes: make(map[string]SchemeData),
			}, nil
		}
		return nil, err
	}

	var schemes AllSchemes
	if err := json.Unmarshal(data, &schemes); err != nil {
		return nil, err
	}

	if schemes.Schemes == nil {
		schemes.Schemes = make(map[string]SchemeData)
	}

	return &schemes, nil
}

// SaveSchemes saves all schemes to file
func SaveSchemes(schemes *AllSchemes) error {
	filePath, err := GetSchemesFilePath()
	if err != nil {
		return err
	}

	data, err := json.MarshalIndent(schemes, "", "  ")
	if err != nil {
		return err
	}

	return os.WriteFile(filePath, data, 0644)
}

// SaveEnvScheme saves an environment scheme
func (a *App) SaveEnvScheme(name string, vars map[string]string) error {
	schemes, err := LoadSchemes()
	if err != nil {
		return err
	}

	// Clone the vars to avoid mutation issues
	schemeData := make(SchemeData)
	for k, v := range vars {
		schemeData[k] = v
	}

	schemes.Schemes[name] = schemeData
	return SaveSchemes(schemes)
}

// GetEnvSchemes returns all saved schemes
func (a *App) GetEnvSchemes() (map[string]map[string]string, error) {
	schemes, err := LoadSchemes()
	if err != nil {
		return nil, err
	}

	result := make(map[string]map[string]string)
	for name, data := range schemes.Schemes {
		result[name] = data
	}
	return result, nil
}

// DeleteEnvScheme deletes a scheme by name
func (a *App) DeleteEnvScheme(name string) error {
	schemes, err := LoadSchemes()
	if err != nil {
		return err
	}

	delete(schemes.Schemes, name)
	return SaveSchemes(schemes)
}

// DuplicateEnvScheme duplicates a scheme with a new name
func (a *App) DuplicateEnvScheme(name string, newName string) error {
	schemes, err := LoadSchemes()
	if err != nil {
		return err
	}

	scheme, exists := schemes.Schemes[name]
	if !exists {
		return fmt.Errorf("scheme '%s' not found", name)
	}

	// Clone the scheme data
	newScheme := make(SchemeData)
	for k, v := range scheme {
		newScheme[k] = v
	}

	schemes.Schemes[newName] = newScheme
	return SaveSchemes(schemes)
}

// ApplyEnvScheme applies a scheme's variables to the current process
func (a *App) ApplyEnvScheme(name string) error {
	schemes, err := LoadSchemes()
	if err != nil {
		return err
	}

	scheme, exists := schemes.Schemes[name]
	if !exists {
		return fmt.Errorf("scheme '%s' not found", name)
	}

	// Apply to current process
	for key, value := range scheme {
		os.Setenv(key, value)
	}

	// Save applied scheme state
	if err := a.SetAppliedScheme(name); err != nil {
		return err
	}

	return nil
}

// ApplyEnvSchemeToShell applies a scheme to shell config (~/.zshrc)
func (a *App) ApplyEnvSchemeToShell(name string) (string, error) {
	schemes, err := LoadSchemes()
	if err != nil {
		return "", err
	}

	scheme, exists := schemes.Schemes[name]
	if !exists {
		return "", fmt.Errorf("scheme '%s' not found", name)
	}

	// Generate shell commands
	var commands strings.Builder
	commands.WriteString("# SwitchEnvs: " + name + "\n")
	for key, value := range scheme {
		commands.WriteString(fmt.Sprintf("export %s=\"%s\"\n", key, value))
	}
	commands.WriteString("# End SwitchEnvs\n")

	return commands.String(), nil
}

// GetSwitchEnvFilePath returns the path to the switch_env file
func GetSwitchEnvFilePath() (string, error) {
	usr, err := user.Current()
	if err != nil {
		return "", err
	}
	return filepath.Join(usr.HomeDir, ".switch_env"), nil
}

// WriteToShellConfig writes environment variables to ~/.switch_env file
// and adds source command to ~/.zshrc if not present
func (a *App) WriteToShellConfig(name string, vars map[string]string) error {
	usr, err := user.Current()
	if err != nil {
		return err
	}

	// Write environment variables to ~/.switch_env
	switchEnvPath := filepath.Join(usr.HomeDir, ".switch_env")

	// Write the entire file with only this scheme's variables
	// This ensures scheme isolation
	var newContent strings.Builder
	newContent.WriteString("# SwitchEnvs: " + name + "\n")
	for key, value := range vars {
		newContent.WriteString(fmt.Sprintf("export %s=\"%s\"\n", key, value))
	}
	newContent.WriteString("# End SwitchEnvs\n")

	// Write to ~/.switch_env
	if err := os.WriteFile(switchEnvPath, []byte(newContent.String()), 0644); err != nil {
		return err
	}

	// Add source command to ~/.zshrc if not present
	zshrcPath := filepath.Join(usr.HomeDir, ".zshrc")
	sourceCmd := "source ~/.switch_env"

	zshrcData, err := os.ReadFile(zshrcPath)
	if err != nil && !os.IsNotExist(err) {
		return err
	}

	zshrcContent := string(zshrcData)
	if !strings.Contains(zshrcContent, sourceCmd) {
		// Append source command
		var newZshrc strings.Builder
		newZshrc.WriteString(zshrcContent)
		if !strings.HasSuffix(zshrcContent, "\n") {
			newZshrc.WriteString("\n")
		}
		newZshrc.WriteString("# SwitchEnvs\n")
		newZshrc.WriteString(sourceCmd + "\n")
		return os.WriteFile(zshrcPath, []byte(newZshrc.String()), 0644)
	}

	return nil
}

// RemoveFromShellConfig removes SwitchEnvs entries from ~/.switch_env
func (a *App) RemoveFromShellConfig(name string) error {
	usr, err := user.Current()
	if err != nil {
		return err
	}

	switchEnvPath := filepath.Join(usr.HomeDir, ".switch_env")

	existingData, err := os.ReadFile(switchEnvPath)
	if err != nil {
		return err
	}

	content := string(existingData)
	lines := strings.Split(content, "\n")
	var filteredLines []string
	skipping := false

	for _, line := range lines {
		if strings.HasPrefix(line, "# SwitchEnvs:") && strings.Contains(line, name) {
			skipping = true
			continue
		}
		if skipping {
			if strings.HasPrefix(line, "# End SwitchEnvs") {
				skipping = false
				continue
			}
			continue
		}
		filteredLines = append(filteredLines, line)
	}

	newContent := strings.Join(filteredLines, "\n")
	return os.WriteFile(switchEnvPath, []byte(newContent), 0644)
}

// ExportSchemes exports all schemes to JSON string
func (a *App) ExportSchemes() (string, error) {
	schemes, err := LoadSchemes()
	if err != nil {
		return "", err
	}

	data, err := json.MarshalIndent(schemes, "", "  ")
	if err != nil {
		return "", err
	}

	return string(data), nil
}

// ExportScheme exports a single scheme to JSON string
func (a *App) ExportScheme(name string) (string, error) {
	schemes, err := LoadSchemes()
	if err != nil {
		return "", err
	}

	scheme, exists := schemes.Schemes[name]
	if !exists {
		return "", fmt.Errorf("scheme '%s' not found", name)
	}

	// Export only this scheme
	exportData := struct {
		Name string     `json:"name"`
		Vars SchemeData `json:"vars"`
	}{
		Name: name,
		Vars: scheme,
	}

	data, err := json.MarshalIndent(exportData, "", "  ")
	if err != nil {
		return "", err
	}

	return string(data), nil
}

// ImportSchemes imports all schemes from JSON string
func (a *App) ImportSchemes(jsonData string) error {
	var schemes AllSchemes
	if err := json.Unmarshal([]byte(jsonData), &schemes); err != nil {
		return err
	}

	if schemes.Schemes == nil {
		schemes.Schemes = make(map[string]SchemeData)
	}

	return SaveSchemes(&schemes)
}

// ImportSchemeData imports a single scheme from JSON string
func (a *App) ImportSchemeData(jsonData, newName string) error {
	var importData struct {
		Name string     `json:"name"`
		Vars SchemeData `json:"vars"`
	}
	if err := json.Unmarshal([]byte(jsonData), &importData); err != nil {
		return err
	}

	schemes, err := LoadSchemes()
	if err != nil {
		return err
	}

	// Use the provided name, or keep the original name
	schemeName := newName
	if schemeName == "" {
		schemeName = importData.Name
	}

	if schemes.Schemes == nil {
		schemes.Schemes = make(map[string]SchemeData)
	}

	schemes.Schemes[schemeName] = importData.Vars
	return SaveSchemes(schemes)
}

// SaveFileToPath saves the given content to the specified file path
func (a *App) SaveFileToPath(filePath, content string) error {
	return os.WriteFile(filePath, []byte(content), 0644)
}

// ReloadCurrentScheme reloads the current scheme's variables to ~/.switch_env
// This is called when a scheme's variables are modified
func (a *App) ReloadCurrentScheme(name string) error {
	schemes, err := LoadSchemes()
	if err != nil {
		return err
	}

	scheme, exists := schemes.Schemes[name]
	if !exists {
		return fmt.Errorf("scheme '%s' not found", name)
	}

	// Apply to current process
	for key, value := range scheme {
		os.Setenv(key, value)
	}

	// Write to ~/.switch_env
	return a.WriteToShellConfig(name, scheme)
}

// Greet returns a greeting for the given name
func (a *App) Greet(name string) string {
	return fmt.Sprintf("Hello %s, It's show time!", name)
}

// DialogOptions represents options for file dialogs
type DialogOptions struct {
	DefaultFilename string
	Title           string
	Filters         []runtime.FileFilter
}

// SaveFileDialog shows a save file dialog and returns the selected path
func (a *App) SaveFileDialog(options DialogOptions) (string, error) {
	dialogOptions := runtime.SaveDialogOptions{
		Title:   options.Title,
		Filters: options.Filters,
	}
	if options.DefaultFilename != "" {
		dialogOptions.DefaultFilename = options.DefaultFilename
	}
	return runtime.SaveFileDialog(a.ctx, dialogOptions)
}
