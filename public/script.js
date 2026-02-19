// Registration form handling
const registerForm = document.getElementById('registerForm');
const messageDiv = document.getElementById('message');
const viewUsersBtn = document.getElementById('viewUsersBtn');
const usersList = document.getElementById('usersList');

// Show message function
function showMessage(text, type) {
    messageDiv.textContent = text;
    messageDiv.className = `message ${type}`;
    
    // Auto hide after 5 seconds
    setTimeout(() => {
        messageDiv.className = 'message';
        messageDiv.textContent = '';
    }, 5000);
}

// Handle form submission
registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    // Get form data
    const formData = {
        id: document.getElementById('id').value.trim(),
        name: document.getElementById('name').value.trim(),
        password: document.getElementById('password').value
    };
    
    // Basic validation
    if (!formData.id || !formData.name || !formData.password) {
        showMessage('All fields are required', 'error');
        return;
    }
    
    // Disable submit button
    const submitBtn = registerForm.querySelector('.btn-submit');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Registering...';
    
    try {
        const response = await fetch('/api/register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(formData)
        });
        
        const result = await response.json();
        
        if (result.success) {
            showMessage(result.message, 'success');
            registerForm.reset();
            // Refresh users list if it's visible
            if (usersList.classList.contains('show')) {
                loadUsers();
            }
        } else {
            showMessage(result.message || 'Registration failed', 'error');
        }
        
    } catch (error) {
        console.error('Error:', error);
        showMessage('An error occurred. Please try again.', 'error');
    } finally {
        // Re-enable submit button
        submitBtn.disabled = false;
        submitBtn.textContent = 'Register';
    }
});

// Load and display users
async function loadUsers() {
    try {
        const response = await fetch('/api/users');
        const result = await response.json();
        
        if (result.success) {
            if (result.data.length === 0) {
                usersList.innerHTML = '<div class="no-users">No registered users yet</div>';
            } else {
                usersList.innerHTML = result.data.map(user => `
                    <div class="user-card">
                        <p class="user-id">ID: ${escapeHtml(user.id)}</p>
                        <p>Name: ${escapeHtml(user.name)}</p>
                        <p>Registered: ${new Date(user.createdAt).toLocaleString()}</p>
                    </div>
                `).join('');
            }
        } else {
            usersList.innerHTML = '<div class="no-users">Failed to load users</div>';
        }
    } catch (error) {
        console.error('Error loading users:', error);
        usersList.innerHTML = '<div class="no-users">Error loading users</div>';
    }
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Toggle users list
viewUsersBtn.addEventListener('click', () => {
    if (usersList.classList.contains('show')) {
        usersList.classList.remove('show');
        viewUsersBtn.textContent = 'View Registered Users';
    } else {
        usersList.classList.add('show');
        viewUsersBtn.textContent = 'Hide Registered Users';
        loadUsers();
    }
});
