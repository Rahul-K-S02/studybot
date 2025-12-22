class StudyAIChat {
    constructor() {
        this.messages = [];
        this.currentTopic = 'general';
        this.messageCount = 0;
        this.isDarkTheme = false;
        this.streamingEnabled = true;
        this.temperature = 0.7;
        this.maxTokens = 1000;
        
        this.initializeElements();
        this.initializeEventListeners();
        this.loadSettings();
        this.loadHistory();
        
        // Initialize message counter
        this.updateMessageCount();
    }

    initializeElements() {
        this.elements = {
            chatMessages: document.getElementById('chatMessages'),
            userInput: document.getElementById('userInput'),
            sendBtn: document.getElementById('sendBtn'),
            typingIndicator: document.getElementById('typingIndicator'),
            themeToggle: document.getElementById('themeToggle'),
            clearChat: document.getElementById('clearChat'),
            settingsBtn: document.getElementById('settingsBtn'),
            settingsModal: document.getElementById('settingsModal'),
            saveSettings: document.getElementById('saveSettings'),
            resetSettings: document.getElementById('resetSettings'),
            historyList: document.getElementById('historyList'),
            messageCount: document.getElementById('messageCount'),
            scrollToBottom: document.getElementById('scrollToBottom'),
            temperature: document.getElementById('temperature'),
            responseLength: document.getElementById('responseLength'),
            modelSelect: document.getElementById('modelSelect'),
            streaming: document.getElementById('streaming'),
            tempValue: document.getElementById('tempValue'),
            lengthValue: document.getElementById('lengthValue')
        };
    }

    initializeEventListeners() {
        // Send message
        this.elements.sendBtn.addEventListener('click', () => this.sendMessage());
        this.elements.userInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        // Auto-resize textarea
        this.elements.userInput.addEventListener('input', this.autoResizeTextarea);

        // Theme toggle
        this.elements.themeToggle.addEventListener('click', () => this.toggleTheme());

        // Clear chat
        this.elements.clearChat.addEventListener('click', () => this.clearChat());

        // Settings
        this.elements.settingsBtn.addEventListener('click', () => this.showSettings());
        this.elements.settingsModal.querySelector('.close-modal').addEventListener('click', () => this.hideSettings());
        this.elements.saveSettings.addEventListener('click', () => this.saveSettings());
        this.elements.resetSettings.addEventListener('click', () => this.resetSettings());

        // Quick questions
        document.querySelectorAll('.quick-question').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const question = e.target.dataset.question;
                this.elements.userInput.value = question;
                this.sendMessage();
            });
        });

        // Topic selection
        document.querySelectorAll('.topic-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.topic-btn').forEach(b => b.classList.remove('active'));
                e.target.closest('.topic-btn').classList.add('active');
                this.currentTopic = e.target.closest('.topic-btn').dataset.topic;
                this.addSystemMessage(`Switched to ${this.getTopicName()} mode. How can I help you with ${this.getTopicName().toLowerCase()}?`);
            });
        });

        // Settings sliders
        this.elements.temperature.addEventListener('input', (e) => {
            this.elements.tempValue.textContent = e.target.value;
        });

        this.elements.responseLength.addEventListener('input', (e) => {
            this.elements.lengthValue.textContent = `${e.target.value} tokens`;
        });

        // Scroll to bottom button
        this.elements.scrollToBottom.addEventListener('click', () => this.scrollToBottom());

        // Close modal on outside click
        this.elements.settingsModal.addEventListener('click', (e) => {
            if (e.target === this.elements.settingsModal) {
                this.hideSettings();
            }
        });

        // Scroll event for FAB
        this.elements.chatMessages.addEventListener('scroll', () => this.handleScroll());

        // Voice input button (placeholder)
        document.querySelector('.voice-btn').addEventListener('click', () => {
            this.showToast('Voice input coming soon!', 'info');
        });
    }

    autoResizeTextarea() {
        this.style.height = 'auto';
        this.style.height = Math.min(this.scrollHeight, 120) + 'px';
    }

    async sendMessage() {
        const message = this.elements.userInput.value.trim();
        if (!message) return;

        // Disable input and button
        this.elements.userInput.disabled = true;
        this.elements.sendBtn.disabled = true;

        // Add user message to chat
        this.addUserMessage(message);

        // Clear input
        this.elements.userInput.value = '';
        this.autoResizeTextarea.call(this.elements.userInput);

        // Show typing indicator
        this.showTypingIndicator();

        try {
            if (this.streamingEnabled) {
                await this.streamResponse(message);
            } else {
                await this.fetchResponse(message);
            }
            
            // Save to history
            this.saveToHistory(message);
            
            // Update message count
            this.updateMessageCount();
            
        } catch (error) {
            console.error('Error:', error);
            this.addErrorMessage('Sorry, I encountered an error. Please try again.');
        } finally {
            // Hide typing indicator
            this.hideTypingIndicator();
            
            // Re-enable input and button
            this.elements.userInput.disabled = false;
            this.elements.sendBtn.disabled = false;
            this.elements.userInput.focus();
            
            // Scroll to bottom
            this.scrollToBottom();
        }
    }

    async streamResponse(message) {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                message: message,
                topic: this.currentTopic,
                temperature: this.temperature,
                max_tokens: this.maxTokens,
                stream: true
            })
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let botMessageElement = this.createBotMessageElement();
        
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            const chunk = decoder.decode(value);
            const lines = chunk.split('\n').filter(line => line.trim());
            
            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    const data = line.slice(6);
                    if (data === '[DONE]') break;
                    
                    try {
                        const parsed = JSON.parse(data);
                        const content = parsed.choices[0]?.delta?.content || '';
                        if (content) {
                            botMessageElement.querySelector('.message-text').innerHTML += this.formatMessage(content);
                            this.scrollToBottom();
                        }
                    } catch (e) {
                        // Continue processing other lines
                    }
                }
            }
        }
    }

    async fetchResponse(message) {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                message: message,
                topic: this.currentTopic,
                temperature: this.temperature,
                max_tokens: this.maxTokens,
                stream: false
            })
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        this.addBotMessage(data.reply);
    }

    addUserMessage(message) {
        const messageElement = this.createMessageElement('user', message);
        this.elements.chatMessages.appendChild(messageElement);
        this.scrollToBottom();
    }

    addBotMessage(message) {
        const messageElement = this.createMessageElement('bot', message);
        this.elements.chatMessages.appendChild(messageElement);
        this.scrollToBottom();
    }

    addSystemMessage(message) {
        const messageElement = this.createMessageElement('system', message);
        this.elements.chatMessages.appendChild(messageElement);
        this.scrollToBottom();
    }

    addErrorMessage(message) {
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-message';
        errorDiv.innerHTML = `
            <i class="fas fa-exclamation-triangle"></i>
            <span>${message}</span>
        `;
        this.elements.chatMessages.appendChild(errorDiv);
        this.scrollToBottom();
    }

    createMessageElement(type, content) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}-message`;
        
        const avatar = type === 'user' ? 
            '<i class="fas fa-user"></i>' : 
            type === 'system' ?
            '<i class="fas fa-info-circle"></i>' :
            '<i class="fas fa-robot"></i>';
        
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        messageDiv.innerHTML = `
            <div class="message-avatar">
                ${avatar}
            </div>
            <div class="message-content">
                <div class="message-text">${this.formatMessage(content)}</div>
                <div class="message-time">
                    <i class="far fa-clock"></i> ${time}
                </div>
            </div>
        `;
        
        return messageDiv;
    }

    createBotMessageElement() {
        const messageDiv = this.createMessageElement('bot', '');
        this.elements.chatMessages.appendChild(messageDiv);
        return messageDiv;
    }

    formatMessage(content) {
        // Format code blocks
        let formatted = content
            .replace(/```(\w+)?\n([\s\S]*?)```/g, (match, lang, code) => {
                const language = lang || 'text';
                return `
                    <div class="code-block">
                        <div class="code-header">
                            <span class="code-language">${language}</span>
                            <button class="copy-btn" onclick="navigator.clipboard.writeText(this.parentElement.parentElement.querySelector('pre').textContent)">
                                <i class="fas fa-copy"></i> Copy
                            </button>
                        </div>
                        <pre><code>${this.escapeHtml(code.trim())}</code></pre>
                    </div>
                `;
            })
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/\n/g, '<br>');

        return formatted;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    showTypingIndicator() {
        this.elements.typingIndicator.classList.add('active');
    }

    hideTypingIndicator() {
        this.elements.typingIndicator.classList.remove('active');
    }

    toggleTheme() {
        this.isDarkTheme = !this.isDarkTheme;
        document.documentElement.setAttribute('data-theme', this.isDarkTheme ? 'dark' : 'light');
        localStorage.setItem('theme', this.isDarkTheme ? 'dark' : 'light');
        
        // Update icon
        const icon = this.elements.themeToggle.querySelector('i');
        icon.className = this.isDarkTheme ? 'fas fa-sun' : 'fas fa-moon';
        
        this.showToast(`Switched to ${this.isDarkTheme ? 'dark' : 'light'} theme`, 'success');
    }

    clearChat() {
        if (confirm('Are you sure you want to clear the chat? This cannot be undone.')) {
            this.elements.chatMessages.innerHTML = `
                <div class="message bot-message">
                    <div class="message-avatar">
                        <i class="fas fa-robot"></i>
                    </div>
                    <div class="message-content">
                        <div class="message-text">
                            <h4>👋 Hello! I'm StudyAI, your intelligent learning assistant!</h4>
                            <p>Chat cleared. What would you like to learn today? 😊</p>
                        </div>
                        <div class="message-time">
                            <i class="far fa-clock"></i> Just now
                        </div>
                    </div>
                </div>
            `;
            this.messageCount = 0;
            this.updateMessageCount();
            this.showToast('Chat cleared', 'success');
        }
    }

    showSettings() {
        this.elements.settingsModal.classList.add('active');
    }

    hideSettings() {
        this.elements.settingsModal.classList.remove('active');
    }

    saveSettings() {
        this.temperature = parseFloat(this.elements.temperature.value);
        this.maxTokens = parseInt(this.elements.responseLength.value);
        this.streamingEnabled = this.elements.streaming.checked;
        
        const settings = {
            temperature: this.temperature,
            maxTokens: this.maxTokens,
            streaming: this.streamingEnabled,
            model: this.elements.modelSelect.value
        };
        
        localStorage.setItem('studyai-settings', JSON.stringify(settings));
        this.hideSettings();
        this.showToast('Settings saved successfully', 'success');
    }

    resetSettings() {
        this.elements.temperature.value = 0.7;
        this.elements.responseLength.value = 1000;
        this.elements.streaming.checked = true;
        this.elements.modelSelect.value = 'llama3.1-8b';
        
        this.elements.tempValue.textContent = '0.7';
        this.elements.lengthValue.textContent = '1000 tokens';
        
        this.showToast('Settings reset to defaults', 'info');
    }

    loadSettings() {
        const saved = localStorage.getItem('studyai-settings');
        if (saved) {
            try {
                const settings = JSON.parse(saved);
                this.temperature = settings.temperature || 0.7;
                this.maxTokens = settings.maxTokens || 1000;
                this.streamingEnabled = settings.streaming !== false;
                
                this.elements.temperature.value = this.temperature;
                this.elements.responseLength.value = this.maxTokens;
                this.elements.streaming.checked = this.streamingEnabled;
                this.elements.modelSelect.value = settings.model || 'llama3-8b-8192';
                
                this.elements.tempValue.textContent = this.temperature;
                this.elements.lengthValue.textContent = `${this.maxTokens} tokens`;
            } catch (e) {
                console.error('Error loading settings:', e);
            }
        }
        
        // Load theme
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme) {
            this.isDarkTheme = savedTheme === 'dark';
            document.documentElement.setAttribute('data-theme', savedTheme);
            const icon = this.elements.themeToggle.querySelector('i');
            icon.className = this.isDarkTheme ? 'fas fa-sun' : 'fas fa-moon';
        }
    }

    saveToHistory(message) {
        const history = JSON.parse(localStorage.getItem('studyai-history') || '[]');
        const historyItem = {
            id: Date.now(),
            message: message.substring(0, 100),
            time: new Date().toLocaleString(),
            topic: this.currentTopic
        };
        
        history.unshift(historyItem);
        if (history.length > 50) history.pop();
        
        localStorage.setItem('studyai-history', JSON.stringify(history));
        this.loadHistory();
    }

    loadHistory() {
        const history = JSON.parse(localStorage.getItem('studyai-history') || '[]');
        this.elements.historyList.innerHTML = '';
        
        history.forEach(item => {
            const div = document.createElement('div');
            div.className = 'history-item';
            div.innerHTML = `
                <div class="history-title">${this.escapeHtml(item.message)}</div>
                <div class="history-time">${item.time}</div>
            `;
            div.addEventListener('click', () => {
                this.loadHistoryItem(item);
            });
            this.elements.historyList.appendChild(div);
        });
    }

    loadHistoryItem(item) {
        this.addSystemMessage(`Loading conversation from ${item.time}...`);
        // In a real implementation, you would load the full conversation here
    }

    updateMessageCount() {
        const messages = this.elements.chatMessages.querySelectorAll('.message');
        this.messageCount = messages.length - 1; // Subtract welcome message
        this.elements.messageCount.textContent = this.messageCount;
    }

    getTopicName() {
        const topics = {
            'general': 'General',
            'programming': 'Programming',
            'math': 'Mathematics',
            'science': 'Science',
            'debug': 'Debugging',
            'study-tips': 'Study Tips',
            'interview': 'Interview Prep'
        };
        return topics[this.currentTopic] || 'General';
    }

    scrollToBottom() {
        this.elements.chatMessages.scrollTop = this.elements.chatMessages.scrollHeight;
        this.elements.scrollToBottom.classList.remove('visible');
    }

    handleScroll() {
        const messages = this.elements.chatMessages;
        const isAtBottom = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 100;
        
        if (isAtBottom) {
            this.elements.scrollToBottom.classList.remove('visible');
        } else {
            this.elements.scrollToBottom.classList.add('visible');
        }
    }

    showToast(message, type = 'info') {
        // Create toast element
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
            <span>${message}</span>
        `;
        
        // Add to body
        document.body.appendChild(toast);
        
        // Show toast
        setTimeout(() => toast.classList.add('show'), 10);
        
        // Remove after 3 seconds
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
}

// Initialize chat when page loads
document.addEventListener('DOMContentLoaded', () => {
    window.chat = new StudyAIChat();
});

// Add toast styles
const toastStyles = document.createElement('style');
toastStyles.textContent = `
.toast {
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%) translateY(100px);
    background: var(--surface);
    color: var(--text);
    padding: 16px 24px;
    border-radius: var(--radius);
    box-shadow: var(--shadow-lg);
    display: flex;
    align-items: center;
    gap: 12px;
    z-index: 1000;
    transition: transform 0.3s cubic-bezier(0.68, -0.55, 0.265, 1.55);
    border-left: 4px solid var(--primary);
    max-width: 90%;
    min-width: 300px;
}

.toast.show {
    transform: translateX(-50%) translateY(0);
}

.toast-success {
    border-left-color: var(--accent);
}

.toast-error {
    border-left-color: var(--danger);
}

.toast i {
    font-size: 20px;
}

.toast-success i {
    color: var(--accent);
}

.toast-error i {
    color: var(--danger);
}
`;
document.head.appendChild(toastStyles);