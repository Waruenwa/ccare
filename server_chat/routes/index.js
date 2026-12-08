const express = require('express');
const router = express.Router();
const {
  getAllMessages,
  saveMessage,
  UploadImage,
  getUsers,
  getStatusEND,
  getPageMessages,
  getStatusSendAdmin,
} = require('../controller/index');
const { GetNoteID, CreateNote, UpdateNote } = require('../controller/note');
const upload = require('../middleware/image');
const { auth } = require('../middleware/auth');

//chat
router.get('/getmessages', auth, getAllMessages);

router.get('/getstatusend', auth, getStatusEND);

// Endpoint POST สำหรับการส่งข้อความ
router.post('/postmessages', auth, saveMessage);

router.get('/getUser', auth, getUsers);

router.get('/getPageMessages', auth, getPageMessages);

router.post('/upload/img', auth, upload, UploadImage);

router.post('/admin/upload/img', (req, res, next) => {
  if (require('../services/chatCenter').enabled()) return res.status(410).json({ error: 'Use authenticated staff Chat API' });
  next();
}, upload, UploadImage);

router.get('/getStatusSendAdmin', getStatusSendAdmin);

//note
router.get('/getnote', GetNoteID);
router.post('/createnote', CreateNote);
router.put('/updatenote', UpdateNote);

module.exports = router;
