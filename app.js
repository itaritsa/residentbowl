const socket = io();

// DOM Elements
const screens = {
    join: document.getElementById('join-screen'),
    participant: document.getElementById('participant-screen'),
    controller: document.getElementById('controller-screen')
};

const nameInput = document.getElementById('name-input');
const joinParticipantBtn = document.getElementById('join-participant-btn');
const joinControllerBtn = document.getElementById('join-controller-btn');

const lockStatus = document.getElementById('lock-status');
const optionBtns = document.querySelectorAll('.option-btn');
const yourAnswerText = document.getElementById('your-answer');

const lockSurveyBtn = document.getElementById('lock-survey-btn');
const resetSurveyBtn = document.getElementById('reset-survey-btn');
const resultsBody = document.getElementById('results-body');

// State
let currentRole = null; // 'participant' | 'controller'
let isSurveyLocked = false;
let mySelectedAnswer = null;
let myUserId = localStorage.getItem('surveyUserId');
if (!myUserId) {
    myUserId = 'user_' + Math.random().toString(36).substr(2, 9);
    localStorage.setItem('surveyUserId', myUserId);
}

// Pre-fill name if available
const savedName = localStorage.getItem('surveyName');
if (savedName) {
    nameInput.value = savedName;
}

// Helpers
function switchScreen(screenName) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[screenName].classList.add('active');
}

function updateParticipantUI(participants) {
    let myTime = '';
    if (participants && participants[myUserId] && participants[myUserId].responseTime) {
        myTime = ` in ${participants[myUserId].responseTime} seconds`;
    }

    if (isSurveyLocked) {
        lockStatus.textContent = "Survey Locked";
        lockStatus.classList.add('locked');
        optionBtns.forEach(btn => btn.disabled = true);
        if (mySelectedAnswer) {
            yourAnswerText.textContent = `Time's up! You selected: ${mySelectedAnswer}${myTime}`;
        } else {
            yourAnswerText.textContent = `Time's up! You did not select an answer.`;
        }
    } else {
        lockStatus.textContent = "Survey Open";
        lockStatus.classList.remove('locked');
        
        // Only enable buttons if they haven't answered yet
        if (mySelectedAnswer == null) {
            optionBtns.forEach(btn => btn.disabled = false);
            yourAnswerText.textContent = ``;
        } else {
            optionBtns.forEach(btn => btn.disabled = true);
            yourAnswerText.textContent = `You selected: ${mySelectedAnswer}${myTime}`;
        }
    }
}

function updateControllerUI(participants) {
    resultsBody.innerHTML = '';
    const participantKeys = Object.keys(participants);
    
    if (participantKeys.length === 0) {
        resultsBody.innerHTML = '<tr><td colspan="2" style="text-align:center; color: var(--text-muted);">No participants yet.</td></tr>';
        return;
    }

    participantKeys.forEach(id => {
        const p = participants[id];
        const tr = document.createElement('tr');
        const ansHtml = p.answer ? `<span class="answer-badge">${p.answer}</span>` : '<span style="color:var(--text-muted)">-</span>';
        const timeHtml = p.responseTime ? `${p.responseTime}s` : '<span style="color:var(--text-muted)">-</span>';
        tr.innerHTML = `
            <td>${p.name}</td>
            <td>${ansHtml}</td>
            <td>${timeHtml}</td>
        `;
        resultsBody.appendChild(tr);
    });
}

// Event Listeners (Join)
joinParticipantBtn.addEventListener('click', () => {
    const name = nameInput.value.trim();
    if (!name) return alert('Please enter your name');
    
    localStorage.setItem('surveyName', name);
    currentRole = 'participant';
    socket.emit('join', { name, role: 'participant', userId: myUserId });
    switchScreen('participant');
});

joinControllerBtn.addEventListener('click', () => {
    currentRole = 'controller';
    socket.emit('join', { name: 'Controller', role: 'controller', userId: myUserId });
    switchScreen('controller');
});

// Event Listeners (Participant)
optionBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
        // Prevent clicking if survey is locked OR if an answer is already selected
        if (isSurveyLocked || mySelectedAnswer != null) return;
        
        const value = e.target.getAttribute('data-value');
        mySelectedAnswer = value;
        
        optionBtns.forEach(b => {
            b.classList.remove('selected');
            b.disabled = true; // Disable all buttons instantly
        });
        e.target.classList.add('selected');
        
        socket.emit('submit_answer', value);
        updateParticipantUI();
    });
});

// Event Listeners (Controller)
function lockSurvey() {
    if (!isSurveyLocked) {
        socket.emit('lock_survey');
    }
}

lockSurveyBtn.addEventListener('click', lockSurvey);

resetSurveyBtn.addEventListener('click', () => {
    socket.emit('reset_survey');
});

document.addEventListener('keydown', (e) => {
    if (currentRole === 'controller' && e.code === 'Space') {
        e.preventDefault(); // Prevent scrolling
        lockSurvey();
    }
});

// Socket Events
socket.on('connect', () => {
    if (currentRole) {
        // Automatically re-join if connection drops and reconnects
        const name = localStorage.getItem('surveyName') || 'Participant';
        socket.emit('join', { name, role: currentRole, userId: myUserId });
    }
});

socket.on('state_update', (state) => {
    isSurveyLocked = state.surveyLocked;
    
    if (currentRole === 'participant') {
        // If unlocked and answers are reset on backend, clear my local selected answer
        if (!isSurveyLocked && state.participants[myUserId] && state.participants[myUserId].answer == null) {
            mySelectedAnswer = null;
            optionBtns.forEach(b => b.classList.remove('selected'));
            yourAnswerText.textContent = '';
        } else if (state.participants[myUserId] && state.participants[myUserId].answer) {
            // Restore answer from backend if we reconnected
            mySelectedAnswer = state.participants[myUserId].answer;
            optionBtns.forEach(b => {
                b.classList.remove('selected');
                if (b.getAttribute('data-value') === mySelectedAnswer) {
                    b.classList.add('selected');
                }
            });
        }
        updateParticipantUI(state.participants);
    } else if (currentRole === 'controller') {
        updateControllerUI(state.participants);
        if (isSurveyLocked) {
            lockSurveyBtn.disabled = true;
            lockSurveyBtn.textContent = 'Survey Locked';
        } else {
            lockSurveyBtn.disabled = false;
            lockSurveyBtn.textContent = 'Lock Survey Now';
        }
    }
});
