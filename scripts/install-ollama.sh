#!/usr/bin/env bash
# LocalMind — Ollama Installer & Setup Script
# This script installs Ollama and downloads the recommended model.
# Usage: bash install-ollama.sh [model_name]
#
# Examples:
#   bash install-ollama.sh                   # Install with default model (llama3.2:3b)
#   bash install-ollama.sh phi4-mini         # Install with phi4-mini
#   bash install-ollama.sh mistral:7b        # Install with mistral 7B

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

# Configuration
DEFAULT_MODEL="${1:-llama3.2:3b}"
OLLAMA_ORIGINS="chrome-extension://*"

echo ""
echo -e "${BOLD}${CYAN}╔══════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║     LocalMind — Ollama Setup          ║${NC}"
echo -e "${BOLD}${CYAN}╚══════════════════════════════════════╝${NC}"
echo ""
echo -e "${BLUE}This script will:${NC}"
echo "  1. Install Ollama (local LLM server)"
echo "  2. Configure CORS for Chrome extensions"
echo "  3. Download model: ${BOLD}${DEFAULT_MODEL}${NC}"
echo ""

# Detect OS
OS="unknown"
if [[ "$OSTYPE" == "darwin"* ]]; then
    OS="mac"
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    OS="linux"
elif [[ "$OSTYPE" == "cygwin" ]] || [[ "$OSTYPE" == "msys" ]] || [[ "$OSTYPE" == "win32" ]]; then
    OS="windows"
fi

echo -e "${BLUE}Detected OS:${NC} ${OS}"
echo ""

# ===== Step 1: Install Ollama =====
echo -e "${BOLD}Step 1: Installing Ollama...${NC}"

if command -v ollama &>/dev/null; then
    OLLAMA_VERSION=$(ollama --version 2>/dev/null | head -1)
    echo -e "${GREEN}✓ Ollama already installed${NC}: ${OLLAMA_VERSION}"
else
    case "$OS" in
        mac)
            if command -v brew &>/dev/null; then
                echo "Installing via Homebrew..."
                brew install ollama
                echo -e "${GREEN}✓ Ollama installed via Homebrew${NC}"
            else
                echo ""
                echo -e "${YELLOW}Homebrew not found. Please install Ollama manually:${NC}"
                echo "  1. Go to https://ollama.com/download/mac"
                echo "  2. Download and install the macOS app"
                echo "  3. Re-run this script"
                exit 1
            fi
            ;;
        linux)
            echo "Installing via official script..."
            curl -fsSL https://ollama.com/install.sh | sh
            echo -e "${GREEN}✓ Ollama installed${NC}"
            ;;
        *)
            echo -e "${RED}Automatic installation not supported on this OS.${NC}"
            echo "Please install Ollama from: https://ollama.com/download"
            exit 1
            ;;
    esac
fi

# ===== Step 2: Configure CORS =====
echo ""
echo -e "${BOLD}Step 2: Configuring CORS for Chrome extension...${NC}"

configure_cors_mac() {
    launchctl setenv OLLAMA_ORIGINS "${OLLAMA_ORIGINS}"
    echo -e "${GREEN}✓ CORS configured for macOS${NC}"
    echo -e "${YELLOW}  Note: You may need to restart Ollama from the menu bar for this to take effect.${NC}"
}

configure_cors_linux_systemd() {
    OVERRIDE_DIR="/etc/systemd/system/ollama.service.d"
    OVERRIDE_FILE="${OVERRIDE_DIR}/cors.conf"

    if sudo mkdir -p "${OVERRIDE_DIR}" 2>/dev/null; then
        sudo tee "${OVERRIDE_FILE}" > /dev/null <<EOF
[Service]
Environment="OLLAMA_ORIGINS=${OLLAMA_ORIGINS}"
EOF
        sudo systemctl daemon-reload
        echo -e "${GREEN}✓ CORS configured via systemd override${NC}"
        return 0
    fi
    return 1
}

configure_cors_linux_env() {
    PROFILE_FILE="$HOME/.profile"
    if [[ -f "$HOME/.bashrc" ]]; then
        PROFILE_FILE="$HOME/.bashrc"
    elif [[ -f "$HOME/.zshrc" ]]; then
        PROFILE_FILE="$HOME/.zshrc"
    fi

    # Check if already set
    if grep -q "OLLAMA_ORIGINS" "${PROFILE_FILE}" 2>/dev/null; then
        echo -e "${GREEN}✓ OLLAMA_ORIGINS already set in ${PROFILE_FILE}${NC}"
    else
        echo "" >> "${PROFILE_FILE}"
        echo "# LocalMind — Ollama CORS for Chrome extensions" >> "${PROFILE_FILE}"
        echo "export OLLAMA_ORIGINS=\"${OLLAMA_ORIGINS}\"" >> "${PROFILE_FILE}"
        echo -e "${GREEN}✓ CORS configured in ${PROFILE_FILE}${NC}"
    fi
}

case "$OS" in
    mac)
        configure_cors_mac
        ;;
    linux)
        if systemctl is-active --quiet ollama 2>/dev/null || systemctl is-enabled --quiet ollama 2>/dev/null; then
            configure_cors_linux_systemd || configure_cors_linux_env
        else
            configure_cors_linux_env
        fi
        ;;
    *)
        echo -e "${YELLOW}Please manually set the OLLAMA_ORIGINS environment variable:${NC}"
        echo "  Variable: OLLAMA_ORIGINS"
        echo "  Value: ${OLLAMA_ORIGINS}"
        ;;
esac

# ===== Step 3: Start Ollama =====
echo ""
echo -e "${BOLD}Step 3: Starting Ollama service...${NC}"

if curl -s http://localhost:11434/api/tags &>/dev/null; then
    echo -e "${GREEN}✓ Ollama is already running${NC}"
else
    case "$OS" in
        mac)
            # Start ollama serve in background
            if command -v brew &>/dev/null && brew services list 2>/dev/null | grep -q ollama; then
                brew services restart ollama
                sleep 2
            else
                echo "Starting Ollama in background..."
                nohup ollama serve > /tmp/ollama.log 2>&1 &
                sleep 3
            fi
            ;;
        linux)
            if systemctl is-enabled --quiet ollama 2>/dev/null; then
                sudo systemctl restart ollama
                sleep 2
            else
                echo "Starting Ollama in background..."
                nohup ollama serve > /tmp/ollama.log 2>&1 &
                sleep 3
            fi
            ;;
        *)
            echo -e "${YELLOW}Please start Ollama manually before continuing.${NC}"
            ;;
    esac

    # Verify it's running
    if curl -s http://localhost:11434/api/tags &>/dev/null; then
        echo -e "${GREEN}✓ Ollama is now running${NC}"
    else
        echo -e "${YELLOW}⚠ Ollama may not be running yet. Please start it manually with: ollama serve${NC}"
    fi
fi

# ===== Step 4: Download Model =====
echo ""
echo -e "${BOLD}Step 4: Downloading model: ${DEFAULT_MODEL}...${NC}"
echo -e "${YELLOW}This may take several minutes depending on your internet connection.${NC}"
echo ""

# Check if model already installed
if ollama list 2>/dev/null | grep -q "${DEFAULT_MODEL%%:*}"; then
    echo -e "${GREEN}✓ Model ${DEFAULT_MODEL} is already installed${NC}"
else
    ollama pull "${DEFAULT_MODEL}"
    echo -e "${GREEN}✓ Model ${DEFAULT_MODEL} downloaded successfully${NC}"
fi

# ===== Done =====
echo ""
echo -e "${BOLD}${GREEN}╔══════════════════════════════════════╗${NC}"
echo -e "${BOLD}${GREEN}║     Setup Complete! 🎉                ║${NC}"
echo -e "${BOLD}${GREEN}╚══════════════════════════════════════╝${NC}"
echo ""
echo -e "  ${BOLD}Ollama:${NC} Running at http://localhost:11434"
echo -e "  ${BOLD}Model:${NC}  ${DEFAULT_MODEL}"
echo ""
echo -e "${BLUE}Next steps:${NC}"
echo "  1. Make sure the LocalMind Chrome extension is installed"
echo "  2. Click the LocalMind icon in your browser toolbar"
echo "  3. Start chatting with your local AI!"
echo ""
echo -e "${CYAN}Other useful models to try:${NC}"
echo "  ollama pull phi4-mini       # Microsoft's efficient 3.8B model (128K context)"
echo "  ollama pull mistral:7b      # Great quality, good for complex tasks"
echo "  ollama pull qwen2.5:3b      # Excellent multilingual model"
echo "  ollama pull llama3.1:8b     # Best quality under 8B parameters"
echo ""
