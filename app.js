// app.js
// Simple Node.js + Express REST API for CodeCraftHub
// Data is persisted in a JSON file: courses.json
// Features:
// - CRUD for courses under /api/courses
// - Auto-incremented id starting from 1
// - Validation for required fields and allowed status values
// - target_date must be in YYYY-MM-DD format
// - created_at timestamp is auto-generated on creation
// - Automatic creation of courses.json if it doesn't exist
// - Basic error handling for API requests and file I/O errors
// - New endpoint: GET /api/courses/stats for basic statistics
// - Runs on port 5000

const express = require('express');
const fs = require('fs').promises;
const path = require('path');

// Create an Express app
const app = express();

// Middleware to parse JSON bodies
app.use(express.json());

const cors = require("cors");
app.use(cors());
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "dashboard.html"));
});

// Path to the JSON data file (in the same directory as this script)
const DATA_FILE = path.resolve(__dirname, 'courses.json');

// Allowed status values
const ALLOWED_STATUSES = ['Not Started', 'In Progress', 'Completed'];

// Utility: ensure the data file exists; create with [] if missing
async function ensureDataFile() {
  try {
    await fs.access(DATA_FILE);
    // File exists
  } catch (err) {
    if (err.code === 'ENOENT') {
      // File doesn't exist yet; create it with an empty array
      await fs.writeFile(DATA_FILE, '[]', 'utf8');
      console.log('Created data file:', DATA_FILE);
    } else {
      // Some other error accessing the file
      throw err;
    }
  }
}

// Utility: read all courses from the JSON file
async function readCourses() {
  try {
    const data = await fs.readFile(DATA_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    // Propagate errors to caller for proper HTTP response
    throw err;
  }
}

// Utility: write all courses to the JSON file
async function writeCourses(courses) {
  try {
    await fs.writeFile(DATA_FILE, JSON.stringify(courses, null, 2), 'utf8');
  } catch (err) {
    throw err;
  }
}

// Utility: validate date in YYYY-MM-DD format and ensure it's a real date
function isValidDateYYYYMMDD(dateStr) {
  if (typeof dateStr !== 'string') return false;
  // Basic format check
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;

  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  // Basic range checks
  if (year < 1000 || year > 9999) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;

  // Check actual date validity (e.g., 2023-02-30 is invalid)
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() + 1 !== month ||
    dt.getDate() !== day
  ) {
    return false;
  }

  return true;
}

// Ensure the data file exists before starting the server
ensureDataFile().then(() => {
  // Start the server after ensuring data file
  const PORT = 5000;
  app.listen(PORT, () => {
    console.log(`CodeCraftHub API server is running on http://localhost:${PORT}`);
  });
}).catch((err) => {
  console.error('Failed to initialize data file:', err);
  process.exit(1);
});

/*
  Routes

  - POST /api/courses
  - GET /api/courses
  - GET /api/courses/:id
  - PUT /api/courses/:id
  - DELETE /api/courses/:id
  - NEW: GET /api/courses/stats
*/

// Create (POST)
app.post('/api/courses', async (req, res) => {
  try {
    const { name, description, target_date, status } = req.body;

    // Validate required fields
    if (!name || !description || !target_date || !status) {
      return res.status(400).json({ error: 'Missing required fields: name, description, target_date, status' });
    }

    // Validate status value
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(', ')}` });
    }

    // Validate date format
    if (!isValidDateYYYYMMDD(target_date)) {
      return res.status(400).json({ error: 'Invalid target_date. Expected format: YYYY-MM-DD' });
    }

    // Read existing courses to determine next id
    const courses = await readCourses();
    const maxId = courses.length > 0 ? Math.max(...courses.map(c => c.id)) : 0;
    const nextId = maxId + 1;

    const newCourse = {
      id: nextId,
      name,
      description,
      target_date,
      status,
      created_at: new Date().toISOString()
    };

    // Persist
    courses.push(newCourse);
    await writeCourses(courses);

    res.status(201).json(newCourse);
  } catch (err) {
    console.error('Error creating course:', err);
    res.status(500).json({ error: 'Internal server error while creating course' });
  }
});

// Read all (GET)
app.get('/api/courses', async (req, res) => {
  try {
    const courses = await readCourses();
    res.json(courses);
  } catch (err) {
    console.error('Error reading courses:', err);
    res.status(500).json({ error: 'Internal server error while reading courses' });
  }
});

// Read one by id (GET)
app.get('/api/courses/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid course id' });
    }

    const courses = await readCourses();
    const course = courses.find(c => c.id === id);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    res.json(course);
  } catch (err) {
    console.error('Error fetching course:', err);
    res.status(500).json({ error: 'Internal server error while fetching course' });
  }
});

// Update (PUT) - replace entire course by id
app.put('/api/courses/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid course id' });
    }

    const { name, description, target_date, status } = req.body;
    // Require all fields for PUT (full replacement)
    if (!name || !description || !target_date || !status) {
      return res.status(400).json({ error: 'Missing required fields: name, description, target_date, status' });
    }

    // Validate status value
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(', ')}` });
    }

    // Validate date format
    if (!isValidDateYYYYMMDD(target_date)) {
      return res.status(400).json({ error: 'Invalid target_date. Expected format: YYYY-MM-DD' });
    }

    const courses = await readCourses();
    const idx = courses.findIndex(c => c.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Preserve created_at; replace other fields
    const existing = courses[idx];
    const updatedCourse = {
      id,
      name,
      description,
      target_date,
      status,
      created_at: existing.created_at
    };

    courses[idx] = updatedCourse;
    await writeCourses(courses);

    res.json(updatedCourse);
  } catch (err) {
    console.error('Error updating course:', err);
    res.status(500).json({ error: 'Internal server error while updating course' });
  }
});

// Delete (DELETE)
app.delete('/api/courses/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid course id' });
    }

    const courses = await readCourses();
    const idx = courses.findIndex(c => c.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Course not found' });
    }

    courses.splice(idx, 1);
    await writeCourses(courses);

    // 204 No Content on successful deletion
    res.status(204).send();
  } catch (err) {
    console.error('Error deleting course:', err);
    res.status(500).json({ error: 'Internal server error while deleting course' });
  }
});

// New: Stats endpoint
// GET /api/courses/stats
app.get('/api/courses/stats', async (req, res) => {
  try {
    const courses = await readCourses();
    // Initialize counters for each status
    const byStatus = {
      'Not Started': 0,
      'In Progress': 0,
      'Completed': 0
    };

    for (const c of courses) {
      if (byStatus.hasOwnProperty(c.status)) {
        byStatus[c.status] += 1;
      }
    }

    res.json({
      total: courses.length,
      by_status: byStatus
    });
  } catch (err) {
    console.error('Error computing stats:', err);
    res.status(500).json({ error: 'Internal server error while computing stats' });
  }
});

// Optional: generic error handler (for unforeseen errors)
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});




