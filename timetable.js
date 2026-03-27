
//waits until the whole HTML page is fully loaded before running any JavaScript 
document.addEventListener('DOMContentLoaded', () => {
  //creating async function called loadTimetable
  async function loadTimetable() {
    const res = await fetch('/timetable'); //send GET request to the backend route /timetable
    const data = await res.json(); //converts the server's response into JSON format
    if (!data.ok) return alert('Error loading timetable'); //error check

    //creates an array of weekdays to be used as table columns
    const days = ['MON','TUE','WED','THU','FRI'];

    //create half hour slots from 8:00 to 22:30
    const times = []; 
    //loops through every hour 
    for (let h = 8; h <= 22; h++) {
      times.push({ start: `${h.toString().padStart(2,'0')}:00:00`, end: `${h.toString().padStart(2,'0')}:30:00` }); //adds first time block (ex: 8:00 to 8:30)
      times.push({ start: `${h.toString().padStart(2,'0')}:30:00`, end: `${(h+1).toString().padStart(2,'0')}:00:00` }); //adds second time block (ex: 8:30 to 9:00)
    }

    //gets the <tbody> section of the table where the rows will be added
    const tbody = document.getElementById('timetableBody');
    tbody.innerHTML = ''; //clears any past timetable rows

    //used to track time blocks already filled by multi-row classes
    const skip = {};
    days.forEach(day => skip[day] = {});

    //for each time slot, create a new table row <tr>
    times.forEach(slot => {
      const tr = document.createElement('tr');

      //time column
      const timeCell = document.createElement('td'); //create new table cell to show the time range
      //splits the time into hours + minutes
      const [sh, sm] = slot.start.split(':'); 
      const [eh, em] = slot.end.split(':');
      timeCell.textContent = `${sh}:${sm} - ${eh}:${em}`; //displays the time range in the first column of the row
      tr.appendChild(timeCell); //adds it to the table row

      //repeat for each day of the week (columns Monday to Friday)
      days.forEach(day => {
        if (skip[day][slot.start]) return; //if this time slot already belongs to a longer class, skip it

        //looks inside timetable data to see if a course starts in this exact day and time, then create a new empty cell for this spot.
        const course = data.timetable.find(c => c.day_of_week === day && c.start_time === slot.start);
        const td = document.createElement('td');

        //if course exists in this slot, fill the block with details
        if (course) {
          //extracts numeric start/end times to calculate duration
          const [csH, csM] = course.start_time.split(':').map(Number);
          const [ceH, ceM] = course.end_time.split(':').map(Number);
          //calculates how long the course lasts and uses rowspan to see how many 30 minute cells it should stretch over
          const durationMinutes = (ceH*60 + ceM) - (csH*60 + csM);
          const rowspan = Math.ceil(durationMinutes / 30);

          //styles the cell as a class blocck and makes the cell span multiple rows vertically
          td.classList.add('course-block');
          td.setAttribute('rowspan', rowspan);
          //shows course name, section, room & time inside the cell
          td.innerHTML = `<b>${course.course_code}</b> (${course.section_code})<br>${course.room}<br>${course.start_time} - ${course.end_time}`;

          //marks all future time slots that belong to this same class and prevents duplicates for longer classes
          for (let i = 0; i < rowspan; i++) { 
            const totalMinutes = csH*60 + csM + i*30; //calculate total minutes from midnight for the current slot in the rowspan
            const nextH = Math.floor(totalMinutes / 60); //convert total minutes back to hours
            const nextM = totalMinutes % 60; //convert total minutes back to minutes
            const nextTime = `${nextH.toString().padStart(2,'0')}:${nextM.toString().padStart(2,'0')}:00`; //format the time as "HH:MM:SS" to match the timetable slot format
            skip[day][nextTime] = true; //mark this time as "already used" for this day so it will be skipped in future iterations
          }
        }
        //add the completed <td> cell into the <tr> row for that day
        tr.appendChild(td);
      });
      //add the enitre row to the table display
      tbody.appendChild(tr);
    });
  }
  //run timetable function immediately when page loads
  loadTimetable();
});
