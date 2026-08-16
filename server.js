const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(__dirname));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

let participants = {}; // userId -> { name, answer, responseTime }
let socketToUser = {}; // socketId -> userId
let surveyLocked = false;
let surveyStartTime = Date.now();

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    // Provide initial state
    socket.emit('state_update', { surveyLocked, participants });

    socket.on('join', ({ name, role, userId }) => {
        if (role === 'participant' && userId) {
            socketToUser[socket.id] = userId;
            if (!participants[userId]) {
                participants[userId] = { name, answer: null, responseTime: null };
            } else {
                participants[userId].name = name; // Update name in case they changed it
            }
            io.emit('state_update', { surveyLocked, participants });
        }
    });

    socket.on('submit_answer', (answer) => {
        const userId = socketToUser[socket.id];
        if (!surveyLocked && userId && participants[userId]) {
            participants[userId].answer = answer;
            participants[userId].responseTime = ((Date.now() - surveyStartTime) / 1000).toFixed(2);
            io.emit('state_update', { surveyLocked, participants });
        }
    });

    socket.on('lock_survey', () => {
        // Can be triggered by controller
        surveyLocked = true;
        io.emit('state_update', { surveyLocked, participants });
    });

    socket.on('reset_survey', () => {
        surveyLocked = false;
        surveyStartTime = Date.now();
        Object.keys(participants).forEach(id => {
            participants[id].answer = null;
            participants[id].responseTime = null;
        });
        io.emit('state_update', { surveyLocked, participants });
    });

    socket.on('disconnect', () => {
        // We no longer delete participants on disconnect so their answers stay visible
        const userId = socketToUser[socket.id];
        if (userId) {
            delete socketToUser[socket.id];
        }
    });
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on port ${PORT}`);
});
