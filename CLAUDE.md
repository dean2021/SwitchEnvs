# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

SwitchEnvs is a desktop environment variable management tool built with Wails (Go + React/TypeScript). It allows users to manage, save, and switch between multiple environment variable configurations. The app features a custom macOS-style frameless window with transparent background and rounded corners.

## Commands

```bash
# Development mode with hot reload (auto-generates Go bindings)
wails dev

# Build production version for current platform
wails build

# Build for specific platform
wails build -platform windows/amd64
wails build -platform darwin/arm64

# Regenerate bindings without running
wails generate module
```

## Architecture

### Backend (Go)

**app.go** contains the main application logic with all Wails-exported methods:

- **Scheme CRUD**: `SaveEnvScheme`, `GetEnvSchemes`, `DeleteEnvScheme`, `DuplicateEnvScheme`
- **Apply/Reload**: `ApplyEnvScheme`, `ReloadCurrentScheme`, `WriteToShellConfig`
- **State persistence**: `GetAppliedScheme`, `SetAppliedScheme`
- **Import/Export**: `ExportSchemes`, `ExportSchemesToFile`, `ImportSchemes`
- **Shell integration**: writes to `~/.switch_env`, auto-adds `source ~/.switch_env` to `~/.zshrc`

**main.go** is the application entry point:
- Frameless window with custom macOS-style title bar
- Transparent background (`BackgroundColour: &options.RGBA{R: 0, G: 0, B: 0, A: 0}`)
- Platform-specific options for macOS and Windows

### Frontend (React + TypeScript + Tailwind CSS)

**App.tsx** is the main component managing all state:
- `schemes`: All saved schemes loaded from `schemes.json`
- `selectedScheme`: Currently selected scheme for viewing/editing
- `appliedScheme`: Last applied scheme (persisted in `applied_scheme.json`)
- Uses `WindowMinimise` and `Quit` from wails runtime for custom title bar
- Uses Lucide React for icons

Frontend bindings are auto-generated in `wailsjs/go/main/App`. Run `wails dev` to regenerate after modifying exported Go methods.

### Data Storage

| Path | Purpose |
|------|---------|
| `~/.switchenvs/schemes.json` | All saved schemes in JSON format |
| `~/.switchenvs/applied_scheme.json` | Persisted applied scheme name |
| `~/.switch_env` | Shell script with `export KEY="value"` entries (current system state) |

## Key Patterns

### Scheme Isolation
When applying or reloading a scheme, the entire `~/.switch_env` content is replaced with that scheme's variables only (see `WriteToShellConfig` at `app.go`).

### Auto-Reload on Modification
When modifying variables in the currently applied scheme, the frontend calls both `ReloadCurrentScheme` and `ApplyEnvScheme` to immediately update the system.

### Frontend-Backend Communication
Go methods are bound via Wails and called from frontend using auto-generated bindings. The frontend uses TypeScript types from `frontend/src/types/index.ts`.

### Window Customization
The custom title bar uses the `--wails-draggable` CSS variable:
- `--wails-draggable: drag` for draggable areas
- `--wails-draggable: no-drag` for buttons (traffic lights, controls)
- Wails runtime functions `WindowMinimise()` and `Quit()` for window controls
