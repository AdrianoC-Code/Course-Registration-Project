document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.add-course-btn').forEach(btn => {
    btn.addEventListener('click', handleAddCourse);
  });
});


// add course handler getting values from courses.html classes / selecton options 
function handleAddCourse(e) {
  const card = e.target.closest('.course-card');
  const courseCode = card.dataset.courseCode;

  const sectionSelect = card.querySelector('.section-select');
  const sectionCode = sectionSelect.value;  

  fetch('/add-course', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ courseCode, sectionCode })
  })
    .then(res => res.json())
    .then(data => {
      alert(data.message);
      console.log('Add course response:', data);
    })
    .catch(err => {
      console.error('Error adding course:', err);
      alert('Error adding course');
    });
}

//  wait until the HTML page is fully loaded before running this script
document.addEventListener('DOMContentLoaded', () => {

    //async function to load all courses for the student
    async function loadCourses() {
        try {
            const res = await fetch('/timetable'); // fetch student's timetable
            const data = await res.json(); // convert the server response from JSON 

            // send message if server returns an error
            if (!data.ok) {
                alert(data.message);
                return;
            }
            
            // select the tbody element of the courses table where rows will be inserted
            const tbody = document.querySelector('#coursesTable tbody');
            tbody.innerHTML = ''; // clear existing table rows before adding new ones
            
            // loop through each course returned from the server
            data.timetable.forEach(course => {
                const tr = document.createElement('tr'); // create new table row element
                // fill the row with course information and buttons
                tr.innerHTML = `
                    <td class="course_code">${course.course_code}</td>
                    <td class="title">${course.title}</td>
                    <td class="section_code">${course.section_code}</td>
                    <td class="day">${course.day_of_week}</td>
                    <td class="start">${course.start_time}</td>
                    <td class="end">${course.end_time}</td>
                    <td class="room">${course.room}</td>
                    <td>
                        <button onclick="deleteCourse('${course.course_code}','${course.section_code}')">Delete</button>
                        <button onclick="exchangeSection('${course.course_code}','${course.section_code}', this)">Exchange Section</button>
                    </td>
                `;
                // add the new rows to the table body
                tbody.appendChild(tr);

                // sync section dropdown in card
                const cardSelect = document.querySelector(`.course-card[data-course-code="${course.course_code}"] .section-select`);
                if (cardSelect) cardSelect.value = course.section_code;
            });
            // error check and returns response
        } catch (err) {
            console.error(err);
            alert('Failed to load courses.');
        }
    }

    // async function to delete a course
    async function deleteCourse(courseCode, sectionCode) {
        // confirmation for the user
        if (!confirm(`Delete ${courseCode} Section ${sectionCode}?`)) return;

        try {
          // send a post request to the server to delete the course
            const res = await fetch('/delete-course', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ courseCode, sectionCode })
            });
            // conver the server response to JSON
            const result = await res.json();
            alert(result.message); // show the server message
            loadCourses(); // reload the course table to show whats deleted
        } catch (err) {
            // if any error, alert the user
            console.error(err);
            alert('Failed to delete course.');
        }
    }

    // async function to exchange a course section
    async function exchangeSection(courseCode, currentSection, button) {
        // determine the enw section to switch between A and B
        const newSection = currentSection === 'A' ? 'B' : 'A';

        // ask the user for confirmation before exchanging
        if (!confirm(`Switch ${courseCode} from Section ${currentSection} to Section ${newSection}?`)) return;

        try {
            // send a post request to the server to update the section
            const res = await fetch('/update-section', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ courseCode, newSection })
            });

            // convert server response to JSON
            const result = await res.json();
            alert(result.message); // show server message

            // if update succeeded and server returned updated course info
            if (result.ok && result.updatedCourse) {
                const row = button.closest('tr');
                // update the row's cells with new section info
                row.querySelector('td.section_code').textContent = result.updatedCourse.section_code;
                row.querySelector('td.day').textContent = result.updatedCourse.day_of_week;
                row.querySelector('td.start').textContent = result.updatedCourse.start_time;
                row.querySelector('td.end').textContent = result.updatedCourse.end_time;
                row.querySelector('td.room').textContent = result.updatedCourse.room;

                // update dropdown in card if needed
                const cardSelect = document.querySelector(`.course-card[data-course-code="${courseCode}"] .section-select`);
                if (cardSelect) cardSelect.value = result.updatedCourse.section_code;
            }
            // if error send message
        } catch (err) {
            console.error(err);
            alert('Failed to exchange section.');
        }
    }

    // make the functions global so the HTML buttons can call them
    window.loadCourses = loadCourses;
    window.deleteCourse = deleteCourse;
    window.exchangeSection = exchangeSection;

    // load courses when the page loads
    loadCourses();
});


// seat counts for each course/section
var seatCounts = {
  "ITEC1000-A": 3,
  "ITEC1000-B": 3,

  "ITEC1010-A": 0,
  "ITEC1010-B": 7,

  "ITEC1610-A": 5,
  "ITEC1610-B": 6,

  "ITEC1620-A": 4,
  "ITEC1620-B": 4,

  "ITEC2210-A": 8,
  "ITEC2210-B": 2,

  "ITEC2600-A": 6,
  "ITEC2600-B": 3,

  "ITEC2610-A": 10,
  "ITEC2610-B": 8,

  "ITEC2620-A": 9,
  "ITEC2620-B": 12,

  "ITEC3010-A": 3,
  "ITEC3010-B": 3
};


// combines the course code and section code into a single string
// use this  to look up the seat count in seatCounts.
function getSeatKey(courseCode, sectionCode) {
  return courseCode + "-" + sectionCode;
}

document.addEventListener('DOMContentLoaded', function () {
  // get every course card on the page 
  var cards = document.querySelectorAll('.course-card');

  // loop through each course card to get the info about section and seats from span tag etc
  for (var i = 0; i < cards.length; i++) {
    (function () {
      var card = cards[i]; 
      var courseCode = card.dataset.courseCode; 
      var sectionSelect = card.querySelector('.section-select'); 
      var seatSpan = card.querySelector('.seat-count'); 

        // get the section and seats number
        var sectionCode = sectionSelect.value;
        var key = getSeatKey(courseCode, sectionCode);
        var seats = seatCounts[key];
        // update the default value of 0 to whatever it in the seatCount object 
        seatSpan.innerText = seats;


        // update the displayed number of seats if change selection optoin
        sectionSelect.addEventListener('change', function (event) {
          var sel = event.target;
          var thisCard = sel.closest('.course-card');
          var thisCourse = thisCard.dataset.courseCode;
          var thisSection = sel.value;
          var thisSeatSpan = thisCard.querySelector('.seat-count');
          var thisKey = getSeatKey(thisCourse, thisSection);
          var thisSeats = seatCounts[thisKey];
          thisSeatSpan.innerText = thisSeats;
        });
      }
    )();
  }

  // connect  waitlist function to all the buttons on courses.html
  // call handleWaitlist function 
  var waitlistButtons = document.querySelectorAll('.waitlist-btn');
  for (var j = 0; j < waitlistButtons.length; j++) {
    waitlistButtons[j].addEventListener('click', handleWaitlist);
  }
});


function handleWaitlist(e) {
  var button = e.target;
  var card = button.closest('.course-card');
  var courseCode = card.dataset.courseCode;
  var sectionSelect = card.querySelector('.section-select');
  var sectionCode = sectionSelect.value;

  // notification that user joined wailist 
  alert(
    'This section is currently full. You have been placed on the waitlist. Current position in queue: 3'
  );

  // 5 second timer to fake another student dropping course and giving user a spot 
  setTimeout(function () {
    // notification to user that a seat opened up
    alert(
      'A seat has opened up. You are being automatically enrolled.'
    );

    // run add-course route to automatically enrol after 5 second timer 
    fetch('/add-course', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseCode: courseCode, sectionCode: sectionCode })
    })
      .then(function (res) {
        return res.json(); 
      })
      .then(function (data) {

        // if add is sucessfull notify user
        if (data.ok) {
          alert('You are now enrolled in ' + courseCode + ' Section ' + sectionCode + '.');
        }
        // message for course failure when checks are failed (see add course for list of course add checks)
        else {
          alert(data.message || 'Could not enroll from waitlist.');
        }
      })
  }, 5000); 
}

