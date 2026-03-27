const express = require('express');
const path = require('path');
const mysql = require('mysql2/promise');
const session = require('express-session');

const app = express();
const PORT = 3000;


// Parse incoming POST form data
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));
app.use(express.json());

// session work 
app.use(session({
  secret: 'NOT SURE WHAT TO PUT HERE YET!!',  
  resave: false,
  saveUninitialized: false
}));


// set up mySQL stuff 
// this works LOCALLY 
const pool = mysql.createPool({
  host: 'localhost',
  user: 'akmw_user1',                       
  password: 'akmw_password123!',          
  database: 'akmw_university'
});

// Test MySQL connection on startup
async function testDBConnection() {
  try {
    const conn = await pool.getConnection();
    console.log('Connected to MySQL');
    conn.release();
  } catch (err) {
    console.error('MySQL Connection Error:', err.message);
  }
}

testDBConnection();


// Homepage redirect to login
app.get('/', (req, res) => {
  res.redirect('/login.html');
});

// Display all the html files we have 
app.get('/login.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'login.html'));
});

app.get('/signup.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'signup.html'));
});

app.get('/index.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/courses.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'courses.html'));
});


// Signup Function that creates database entry for student 
app.post('/registerUser', async (req, res) => {
  try {
    const { name, student_no, password } = req.body;

    console.log('Signup data received:', { name, student_no, password });

    if (!name || !student_no || !password) {
      return res.status(400).send(`
        <h1>All fields are required.</h1>
        <a href="/signup.html">Back to Sign Up</a>
      `);
    }

    //sql function to insert data
    const sql = `
      INSERT INTO users (name, student_no, password)
      VALUES (?, ?, ?)
    `;

    await pool.query(sql, [name, student_no, password]);

    return res.redirect('/login.html');


  } catch (err) {
    console.error('Error during signup:', err);

    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).send(`
        <h1>Student number already exists.</h1>
        <a href="/signup.html">Try Again</a>
      `);
    }

    res.status(500).send('<h1>Server Error</h1>');
  }
});

// login function that checks data against database rows 
app.post('/loginATTEMPT', async (req, res) => {
  try {
    const { name, student_no, password } = req.body;

    console.log('Login attempt:', { name, student_no, password });

    if (!name || !student_no || !password) {
      return res.status(400).send(`
        <h1>All fields are required.</h1>
        <a href="/login.html">Back to Login</a>
      `);
    }

    //sql function to query user data with database 
    const sql = `
      SELECT * FROM users
      WHERE name = ? AND student_no = ? AND password = ?
    `;
    
    const [rows] = await pool.query(sql, [name, student_no, password]);

    if (rows.length === 0) {
      return res.status(401).send(`
        <h1>Invalid credentials.</h1>
        <a href="/login.html">Try Again</a>
      `);
    }

    // after successful login
    req.session.student_no = rows[0].student_no;
    req.session.studentName = rows[0].name;

    return res.redirect('/index.html');

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).send('<h1>Server Error</h1>');
  }
});


// add course route - BIG MAIN FUNCTION
app.post('/add-course', async (req, res) => {

  //sent student number course code and section code in req
  const studentNo = req.session.student_no;
  const { courseCode, sectionCode } = req.body;

  // 1st check - must be logged in to add a course
  if (!studentNo) {
    return res.status(401).json({ ok: false, message: 'You must be logged in.' });
  }

  // 2nd check - check prerequisites
  // get the course codes of the prerequisites from the prereq table where course code is = to req.body (courseCode)
  try {
    const [prereqs] = await pool.query(
      `SELECT prereq_course_code
       FROM course_prerequisites
       WHERE course_code = ?`,
      [courseCode]
    );

    // get all courses the student has actually COMPLETED (manually create this student in sql for demo)
    if (prereqs.length > 0) {
      const [completedCourses] = await pool.query(
        `SELECT course_code
         FROM student_course_history
         WHERE student_no = ? AND status = 'COMPLETED'`,
        [studentNo]
      );

      // get array of completed courses from query result to look through 
      let completedCoursesArray = [];
      for (let i = 0; i < completedCourses.length; i++) {
        completedCoursesArray.push(completedCourses[i].course_code);
      }

      // check each prerequisite manually
      let missing = [];
      for (let i = 0; i < prereqs.length; i++) {
        let prereq = prereqs[i].prereq_course_code;

        // if the completedCoursesArray does not have the prerequisite[i] from the sql query then push it to ..
        // the new array 
        if (!completedCoursesArray.includes(prereq)) {
          missing.push(prereq);
        }
      }

      // if missing array has anything in it then you're missing a prerequisite 
      if (missing.length > 0) {
        return res.status(400).json({
          ok: false,
          message: "You are missing prerequisites: " + missing.join(", ")
          });
      }
    }

    // 3rd check - check time slot overlap function 
    // get day/time for the section the student is trying to add
    const [[newSection]] = await pool.query(
      `SELECT day_of_week, start_time, end_time
       FROM sections
       WHERE course_code = ? AND section_code = ?`,
      [courseCode, sectionCode]
    );

    // get all current IN_PROGRESS sections for this student
    // combine student_course_history with section table for proper info
    const [currentSections] = await pool.query(
      
      // get the course time info (day,sTime, eTime etc...) from the JOIN of student course history and sections.
      // join on the section+course code from the course history table with the table with all the sections
      // do ALL that but only for the student who made the req and who has classes going right now
      // wow this took me forever this schema is tough to work with 
      `SELECT s.course_code,
              s.section_code,
              s.day_of_week,
              s.start_time,
              s.end_time
       FROM student_course_history sch
       JOIN sections s
         ON sch.course_code = s.course_code
        AND sch.section_code = s.section_code
       WHERE sch.student_no = ?
         AND sch.status = 'IN_PROGRESS'`,
      [studentNo]
    );

    // check for overlapping times on the same day
    // check for "equality" b/w querry of current sections (ie "IN_PROGESS") and querry for new section (course being added)
    const conflict = currentSections.find(sec =>
      sec.day_of_week === newSection.day_of_week &&
      newSection.start_time < sec.end_time &&
      newSection.end_time > sec.start_time
    );

    if (conflict) {
      return res.status(400).json({
        ok: false,
        message: `Time conflict with ${conflict.course_code} (Section ${conflict.section_code}).`
      });
    }

    // passed all checks insert course into student_course_history
    await pool.query(
      `INSERT INTO student_course_history (student_no, course_code, section_code, status)
       VALUES (?, ?, ?, 'IN_PROGRESS')`,
      [studentNo, courseCode, sectionCode]
    );

    return res.json({
      ok: true,
      message: 'Course added to your history!'
    });

  } catch (err) {
    console.error('Error in /add-course:', err);
    return res.status(500).json({ ok: false, message: 'Server error.' });
  }
});


// test to view working session 
app.get('/whoami', (req, res) => {
  res.send(req.session);
});

// get route to fetch the student's timetable
// works by checking if a student is logged in, queries the database for their current courses with scheduling info, and returns it as JSON. 
app.get('/timetable', async (req, res) => {
  // retrieves the currently logged in student's number from the session to identify whose timetable to fetch
  const studentNo = req.session.student_no;
  
  // checks if ths student is logged in, if not return error
  if (!studentNo) {
    return res.status(401).json({ ok: false, message: 'You must be logged in.' });
  }

  // selects the columns we want to send to the frontend by using neccessary information gained from the sql command
  try {
    // get all courses the student is currently enrolled in, including: course code, section, title, day, start/end times, and room by joining student_course_history with sections and courses tables
    const [rows] = await pool.query(`
      SELECT sch.course_code,
             c.title,
             sch.section_code,
             s.day_of_week,
             s.start_time,
             s.end_time,
             s.room
      FROM student_course_history sch
      JOIN sections s
        ON sch.course_code = s.course_code
       AND sch.section_code = s.section_code
      JOIN courses c
        ON sch.course_code = c.course_code
      WHERE sch.student_no = ? AND sch.status = 'IN_PROGRESS';
    `, [studentNo]); 

    //sends back the result as a JSON
    res.json({ ok: true, timetable: rows });
    
    // handles error for the query
  } catch (err) {
    console.error('Error fetching timetable:', err);
    res.status(500).json({ ok: false, message: 'Server error.' });
  }
});

// post route to delete a course for a student
app.post('/delete-course', async (req, res) => {
  // get the student number from the session
  const studentNo = req.session.student_no;
  // extract courseCode and sectionCode from the request body
  const { courseCode, sectionCode } = req.body;

  // checks if ths student is logged in, if not return error
  if (!studentNo) {
    return res.status(401).json({ ok: false, message: 'You must be logged in.' });
  }

  // runs sql command to remove the course from this student
  try {
    const [result] = await pool.query(
      `DELETE FROM student_course_history 
       WHERE student_no = ? 
         AND course_code = ? 
         AND section_code = ? 
         AND status = 'IN_PROGRESS'`,
      [studentNo, courseCode, sectionCode]
    );

    // check if any rows were actually deleted
    if (result.affectedRows === 0) {
      return res.json({ ok: false, message: 'No matching course found to delete.' });
    }
    // if delete is successfull, return a success mesage
    res.json({ ok: true, message: 'Course deleted successfully!' });
    // catches error
  } catch (err) {
    console.error('Error deleting course:', err);
    res.status(500).json({ ok: false, message: 'Server error.' });
  }
});

// post route to update a student's section for a course
// works by confirming the student is enrolled in the course, update section code, fetch the updated information
app.post('/update-section', async (req, res) => {
  try {
    const { courseCode, newSection } = req.body; // extract course code and new section from the request body
    const studentNo = req.session.student_no; // get the currently logged-in student number from the session

    // checks if ths student is logged in, if not return error
    if (!studentNo) {
      return res.status(401).json({ ok: false, message: 'You must be logged in.' });
    }

    // check if the student is currently enrolled in this course 
    const [course] = await pool.query(
      `SELECT * FROM student_course_history 
       WHERE student_no = ? AND course_code = ? AND status = 'IN_PROGRESS'`,
      [studentNo, courseCode]
    );

    // if no course is found, return an error message
    if (!course || course.length === 0) {
      return res.json({ ok: false, message: 'Course not found.' });
    }

    // update the section_code for this course in the student's history
    await pool.query(
      `UPDATE student_course_history
       SET section_code = ?
       WHERE student_no = ? AND course_code = ?`,
      [newSection, studentNo, courseCode]
    );

    // fetch the updated section info (day, time, room, course title) to return to the frontend
    const [updated] = await pool.query(
      `SELECT s.course_code, s.section_code, s.day_of_week, s.start_time, s.end_time, s.room, c.title
       FROM sections s
       JOIN courses c ON s.course_code = c.course_code
       WHERE s.course_code = ? AND s.section_code = ?`,
      [courseCode, newSection]
    );

    // error check for if updated info is not found
    if (!updated || updated.length === 0) {
      return res.json({ ok: false, message: 'Updated timetable info not found.' });
    }
    // success message
    res.json({ ok: true, message: `Switched to Section ${newSection}.`, updatedCourse: updated[0] });
    
    // catch errors and return error message
  } catch (err) {
    console.error('Error updating section:', err);
    res.status(500).json({ ok: false, message: 'Server error.' });
  }
});


// Start Server
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
