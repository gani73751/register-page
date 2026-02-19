const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const Redis = require('ioredis');
const bcrypt = require('bcryptjs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Valkey (Redis) connection
// Using localhost:6379 for local Valkey instance
let redis;
let useInMemory = false;
const inMemoryDB = new Map();
const inMemoryUsers = new Set();

try {
  redis = new Redis({
    host: 'localhost',
    port: 6379,
    connectTimeout: 5000,
    maxRetriesPerRequest: 3,
    retryStrategy: (times) => {
      if (times > 3) {
        console.log('Valkey not available, switching to in-memory mode');
        useInMemory = true;
        return null; // Stop retrying
      }
      return Math.min(times * 100, 1000);
    }
  });

  redis.on('connect', () => {
    console.log('Connected to Valkey database');
  });

  redis.on('error', (err) => {
    if (!useInMemory) {
      console.log('Valkey connection failed, using in-memory storage');
      useInMemory = true;
    }
  });
} catch (err) {
  console.log('Valkey not available, using in-memory storage');
  useInMemory = true;
}

// In-memory database helpers
const db = {
  hset: async (key, data) => {
    if (useInMemory) {
      inMemoryDB.set(key, data);
      return 1;
    }
    return redis.hset(key, data);
  },
  hget: async (key, field) => {
    if (useInMemory) {
      const data = inMemoryDB.get(key);
      return data ? data[field] : null;
    }
    return redis.hget(key, field);
  },
  hgetall: async (key) => {
    if (useInMemory) {
      return inMemoryDB.get(key) || null;
    }
    return redis.hgetall(key);
  },
  sadd: async (set, member) => {
    if (useInMemory) {
      inMemoryUsers.add(member);
      return 1;
    }
    return redis.sadd(set, member);
  },
  smembers: async (set) => {
    if (useInMemory) {
      return Array.from(inMemoryUsers);
    }
    return redis.smembers(set);
  }
};

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Registration endpoint
app.post('/api/register', async (req, res) => {
  try {
    const { id, name, password } = req.body;

    // Validation
    if (!id || !name || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'All fields are required' 
      });
    }

    // Check if user already exists
    const existingUser = await db.hget(`user:${id}`, 'id');
    if (existingUser) {
      return res.status(409).json({ 
        success: false, 
        message: 'User with this ID already exists' 
      });
    }

    // Hash password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Store user data in Valkey (using hash)
    await db.hset(`user:${id}`, {
      id: id,
      name: name,
      password: hashedPassword,
      createdAt: new Date().toISOString()
    });

    // Add user ID to a set for easy listing
    await db.sadd('users', id);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: { id, name }
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Get all users endpoint (for verification)
app.get('/api/users', async (req, res) => {
  try {
    const userIds = await db.smembers('users');
    const users = [];

    for (const userId of userIds) {
      const userData = await db.hgetall(`user:${userId}`);
      if (userData) {
        users.push({
          id: userData.id,
          name: userData.name,
          createdAt: userData.createdAt
        });
      }
    }

    res.json({
      success: true,
      count: users.length,
      data: users
    });

  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Serve the main page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
