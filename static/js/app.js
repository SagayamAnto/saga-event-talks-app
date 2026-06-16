document.addEventListener('DOMContentLoaded', () => {
    // State Variables
    let allUpdates = [];
    let filteredUpdates = [];
    let currentFilter = 'all';
    let searchQuery = '';
    let simulatedTweets = JSON.parse(localStorage.getItem('bq_simulated_tweets') || '[]');

    // DOM Elements
    const refreshBtn = document.getElementById('refresh-btn');
    const searchInput = document.getElementById('search-input');
    const filterPillsContainer = document.getElementById('filter-pills-container');
    const timelineContainer = document.getElementById('notes-timeline');
    const loadingIndicator = document.getElementById('loading-indicator');
    const errorIndicator = document.getElementById('error-indicator');
    const errorMessage = document.getElementById('error-message');
    const emptyIndicator = document.getElementById('empty-indicator');
    const retryBtn = document.getElementById('retry-btn');
    
    // Stats Element
    const statTotal = document.querySelector('#stat-total .stat-value');
    const statFeatures = document.querySelector('#stat-features .stat-value');
    const statFixes = document.querySelector('#stat-fixes .stat-value');

    // Tweet Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const modalCancelBtn = document.getElementById('modal-cancel-btn');
    const modalSimulateBtn = document.getElementById('modal-simulate-btn');
    const modalTweetBtn = document.getElementById('modal-tweet-btn');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const tweetPreviewTag = document.getElementById('tweet-preview-tag');
    const tweetPreviewText = document.getElementById('tweet-preview-text');
    const charCountText = document.getElementById('char-count-text');
    const progressCircle = document.querySelector('.progress-ring__circle');
    
    // Live Tweet Feed Elements
    const simulatedTweetsList = document.getElementById('simulated-tweets-list');
    const tweetCountBadge = document.getElementById('tweet-count-badge');

    // Progress Ring Calculations
    const radius = progressCircle.r.baseVal.value;
    const circumference = radius * 2 * Math.PI;
    progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    progressCircle.style.strokeDashoffset = circumference;

    // Initial load
    fetchReleaseNotes();
    renderSimulatedTweets();

    // Event Listeners
    refreshBtn.addEventListener('click', () => {
        // Add rotation animation class
        refreshBtn.querySelector('svg').classList.add('spinning');
        fetchReleaseNotes();
    });

    retryBtn.addEventListener('click', fetchReleaseNotes);

    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        applyFilters();
    });

    filterPillsContainer.addEventListener('click', (e) => {
        if (e.target.classList.contains('pill')) {
            // Update active pill
            document.querySelectorAll('.pill').forEach(pill => pill.classList.remove('active'));
            e.target.classList.add('active');
            
            currentFilter = e.target.dataset.filter;
            applyFilters();
        }
    });

    // Close Modal Events
    closeModalBtn.addEventListener('click', hideTweetModal);
    modalCancelBtn.addEventListener('click', hideTweetModal);
    
    // Close modal on clicking outside the card
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            hideTweetModal();
        }
    });

    // Tweet Textarea Listener for char count & circle progress
    tweetTextarea.addEventListener('input', updateCharCount);

    // API Call to Fetch Release Notes
    async function fetchReleaseNotes() {
        showLoading(true);
        hideError();
        hideEmptyState();

        try {
            const response = await fetch('/api/release-notes');
            const result = await response.json();
            
            if (result.status === 'success') {
                allUpdates = result.data;
                filteredUpdates = [...allUpdates];
                
                updateStats();
                applyFilters();
            } else {
                showError(result.message || 'Unknown server error');
            }
        } catch (err) {
            showError('Network error connecting to Flask backend. Please make sure the backend server is running.');
        } finally {
            showLoading(false);
            refreshBtn.querySelector('svg').classList.remove('spinning');
        }
    }

    // Update Dashboard Metrics
    function updateStats() {
        statTotal.textContent = allUpdates.length;
        
        const featuresCount = allUpdates.filter(u => u.type.toLowerCase().includes('feature')).length;
        statFeatures.textContent = featuresCount;
        
        const fixesCount = allUpdates.filter(u => {
            const type = u.type.toLowerCase();
            return type.includes('fix') || type.includes('issue') || type.includes('deprecated');
        }).length;
        statFixes.textContent = fixesCount;
    }

    // Filter and Search logic
    function applyFilters() {
        filteredUpdates = allUpdates.filter(item => {
            // 1. Filter by category pill
            let matchesCategory = false;
            const type = item.type.toLowerCase();
            
            if (currentFilter === 'all') {
                matchesCategory = true;
            } else if (currentFilter === 'feature' && type.includes('feature')) {
                matchesCategory = true;
            } else if (currentFilter === 'fix' && type.includes('fix')) {
                matchesCategory = true;
            } else if (currentFilter === 'issue' && type.includes('issue')) {
                matchesCategory = true;
            } else if (currentFilter === 'deprecated' && type.includes('deprecated')) {
                matchesCategory = true;
            } else if (currentFilter === 'general' && !type.includes('feature') && !type.includes('fix') && !type.includes('issue') && !type.includes('deprecated')) {
                matchesCategory = true;
            }

            // 2. Filter by search text query
            let matchesSearch = false;
            if (!searchQuery) {
                matchesSearch = true;
            } else {
                const text = item.text.toLowerCase();
                const date = item.date.toLowerCase();
                const catType = item.type.toLowerCase();
                
                matchesSearch = text.includes(searchQuery) || date.includes(searchQuery) || catType.includes(searchQuery);
            }

            return matchesCategory && matchesSearch;
        });

        renderTimeline();
    }

    // Render Release Notes Timeline
    function renderTimeline() {
        timelineContainer.innerHTML = '';
        
        if (filteredUpdates.length === 0) {
            showEmptyState(true);
            return;
        }
        
        showEmptyState(false);

        // Group filtered updates by Date
        const grouped = {};
        filteredUpdates.forEach(update => {
            if (!grouped[update.date]) {
                grouped[update.date] = [];
            }
            grouped[update.date].push(update);
        });

        // Loop through dates chronologically
        Object.keys(grouped).forEach(date => {
            const dateGroup = document.createElement('div');
            dateGroup.className = 'timeline-group';
            
            // Header for date
            const dateHeader = document.createElement('div');
            dateHeader.className = 'timeline-date';
            dateHeader.textContent = date;
            
            const dot = document.createElement('div');
            dot.className = 'timeline-dot';
            
            // Highlight dot based on the types in this date group
            const groupTypes = grouped[date].map(u => u.type.toLowerCase());
            if (groupTypes.some(t => t.includes('issue'))) {
                dot.style.borderColor = 'var(--color-issue)';
            } else if (groupTypes.some(t => t.includes('deprecated'))) {
                dot.style.borderColor = 'var(--color-deprecated)';
            } else if (groupTypes.some(t => t.includes('fix'))) {
                dot.style.borderColor = 'var(--color-fix)';
            } else if (groupTypes.some(t => t.includes('feature'))) {
                dot.style.borderColor = 'var(--color-feature)';
            }

            dateGroup.appendChild(dateHeader);
            dateGroup.appendChild(dot);

            // Add cards for each update under this date
            grouped[date].forEach(update => {
                const itemDiv = document.createElement('div');
                itemDiv.className = 'timeline-item';
                
                // Set CSS class mapping for styles
                let typeClass = 'general';
                const typeLower = update.type.toLowerCase();
                if (typeLower.includes('feature')) typeClass = 'feature';
                else if (typeLower.includes('fix')) typeClass = 'fix';
                else if (typeLower.includes('issue')) typeClass = 'issue';
                else if (typeLower.includes('deprecated')) typeClass = 'deprecated';

                itemDiv.innerHTML = `
                    <div class="release-card" data-id="${update.id}">
                        <div class="card-header">
                            <span class="badge-type ${typeClass}">${update.type}</span>
                            <div class="card-actions">
                                <a href="${update.link}" target="_blank" class="action-btn" title="View Official Source">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                        <path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                    </svg>
                                </a>
                                <button class="action-btn tweet-btn" title="Compose Tweet">
                                    <svg viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                        <div class="card-content">
                            ${update.html}
                        </div>
                    </div>
                `;

                // Add Tweet button listener
                const tweetBtn = itemDiv.querySelector('.tweet-btn');
                tweetBtn.addEventListener('click', () => showTweetModal(update));

                dateGroup.appendChild(itemDiv);
            });

            timelineContainer.appendChild(dateGroup);
        });
    }

    // Modal Control: Show
    function showTweetModal(update) {
        // Construct pre-filled tweet draft
        const prefix = `BigQuery ${update.type} (${update.date}): `;
        const suffix = `\n\nRead more: ${update.link} #BigQuery #GoogleCloud`;
        
        // Calculate max text length available for the excerpt
        const baseLength = prefix.length + suffix.length;
        const maxExcerptLength = 280 - baseLength - 5; // offset for ellipses
        
        let excerpt = update.text;
        if (excerpt.length > maxExcerptLength) {
            excerpt = excerpt.substring(0, maxExcerptLength) + '...';
        }
        
        const fullTweetText = `${prefix}${excerpt}${suffix}`;
        
        // Populate modal UI
        tweetTextarea.value = fullTweetText;
        tweetPreviewTag.textContent = update.type;
        tweetPreviewTag.className = `preview-tag ${update.type.toLowerCase().includes('feature') ? 'feature' : update.type.toLowerCase().includes('fix') ? 'fix' : 'issue'}`;
        tweetPreviewText.textContent = update.text;
        
        updateCharCount();
        
        // Bind click events with parameters
        modalTweetBtn.onclick = () => postRealTweet(tweetTextarea.value);
        modalSimulateBtn.onclick = () => simulateTweetAction(tweetTextarea.value, update.type);
        
        // Display modal
        tweetModal.classList.remove('hidden');
        tweetTextarea.focus();
    }

    // Modal Control: Hide
    function hideTweetModal() {
        tweetModal.classList.add('hidden');
    }

    // Character Counter & SVG Progress Ring logic
    function updateCharCount() {
        const text = tweetTextarea.value;
        const currentLength = text.length;
        const maxLength = 280;
        const remaining = maxLength - currentLength;

        // Update Text Counter
        charCountText.textContent = remaining;
        
        // Progress Ring offset
        const percentage = Math.min(100, (currentLength / maxLength) * 100);
        const offset = circumference - (percentage / 100) * circumference;
        progressCircle.style.strokeDashoffset = offset;

        // Visual alert updates
        if (remaining < 0) {
            charCountText.style.color = '#EF4444';
            progressCircle.style.stroke = '#EF4444';
            modalTweetBtn.disabled = true;
            modalSimulateBtn.disabled = true;
        } else if (remaining <= 20) {
            charCountText.style.color = '#F59E0B';
            progressCircle.style.stroke = '#F59E0B';
            modalTweetBtn.disabled = false;
            modalSimulateBtn.disabled = false;
        } else {
            charCountText.style.color = 'var(--text-secondary)';
            progressCircle.style.stroke = 'var(--color-feature)';
            modalTweetBtn.disabled = false;
            modalSimulateBtn.disabled = false;
        }
        
        if (currentLength === 0) {
            modalTweetBtn.disabled = true;
            modalSimulateBtn.disabled = true;
        }
    }

    // Action: Post Real X/Twitter Intent
    function postRealTweet(text) {
        const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(url, '_blank');
        hideTweetModal();
        showToast('Intent Loaded', 'Opened X/Twitter composer in a new tab.', '🚀');
    }

    // Action: Simulate Tweet locally
    function simulateTweetAction(text, type) {
        const newTweet = {
            id: Date.now().toString(),
            text: text,
            type: type,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        
        simulatedTweets.unshift(newTweet);
        
        // Keep list to max 10
        if (simulatedTweets.length > 10) {
            simulatedTweets.pop();
        }
        
        localStorage.setItem('bq_simulated_tweets', JSON.stringify(simulatedTweets));
        
        hideTweetModal();
        renderSimulatedTweets();
        showToast('Tweet Simulated', 'Your tweet was successfully posted to the local dashboard.', '🐦', 'tweet-toast');
    }

    // Render Simulated Tweets List in Sidebar
    function renderSimulatedTweets() {
        simulatedTweetsList.innerHTML = '';
        tweetCountBadge.textContent = simulatedTweets.length;

        if (simulatedTweets.length === 0) {
            simulatedTweetsList.innerHTML = `
                <div class="empty-tweets">
                    <p>No tweets posted yet. Select an update and share it!</p>
                </div>
            `;
            return;
        }

        simulatedTweets.forEach(tweet => {
            const tweetDiv = document.createElement('div');
            tweetDiv.className = 'tweet-feed-item';
            
            tweetDiv.innerHTML = `
                <div class="tweet-feed-header">
                    <div class="tweet-feed-avatar">X</div>
                    <span class="user-handle">@BigQueryPulse</span>
                    <span class="tweet-feed-time">${tweet.timestamp}</span>
                </div>
                <div class="tweet-feed-text">${escapeHTML(tweet.text)}</div>
            `;
            
            simulatedTweetsList.appendChild(tweetDiv);
        });
    }

    // Toast Notification Creator
    function showToast(title, message, icon = 'ℹ️', customClass = '') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${customClass}`;
        
        toast.innerHTML = `
            <div class="toast-icon">${icon}</div>
            <div class="toast-content">
                <div class="toast-title">${title}</div>
                <div class="toast-message">${message}</div>
            </div>
        `;
        
        container.appendChild(toast);
        
        // Auto remove toast after 4 seconds
        setTimeout(() => {
            toast.style.animation = 'fadeOut 0.4s forwards';
            setTimeout(() => toast.remove(), 400);
        }, 4000);
    }

    // Helper Utility: Escape HTML text to prevent XSS in simulated tweets
    function escapeHTML(text) {
        return text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    // State Display Toggles
    function showLoading(show) {
        if (show) loadingIndicator.classList.remove('hidden');
        else loadingIndicator.classList.add('hidden');
    }

    function showError(msg) {
        errorMessage.textContent = msg;
        errorIndicator.classList.remove('hidden');
    }

    function hideError() {
        errorIndicator.classList.add('hidden');
    }

    function showEmptyState(show) {
        if (show) emptyIndicator.classList.remove('hidden');
        else emptyIndicator.classList.add('hidden');
    }

    function hideEmptyState() {
        emptyIndicator.classList.add('hidden');
    }
});
