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

let participants = {}; // socketId -> { name, answer, responseTime }
let surveyLocked = false;
let surveyStartTime = Date.now();

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    // Provide initial state
    socket.emit('state_update', { surveyLocked, participants });

    socket.on('join', ({ name, role }) => {
        if (role === 'participant') {
            participants[socket.id] = { name, answer: null, responseTime: null };
            io.emit('state_update', { surveyLocked, participants });
        }
    });

    socket.on('submit_answer', (answer) => {
        if (!surveyLocked && participants[socket.id]) {
            participants[socket.id].answer = answer;
            participants[socket.id].responseTime = ((Date.now() - surveyStartTime) / 1000).toFixed(2);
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
        if (participants[socket.id]) {
            delete participants[socket.id];
            io.emit('state_update', { surveyLocked, participants });
        }
    });
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on port ${PORT}`);
});
