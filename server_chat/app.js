const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const { readdirSync } = require('fs');
const morgan = require('morgan');
const cors = require('cors');
const { connectDB } = require('./config/config');
const { saveMessageToDb } = require('./controller/saveMsgToDb');
const { createChatSendHandler } = require('./controller/chatSendHandler');
const { enabled: centerEnabled, getCenter } = require('./services/chatCenter');
const { registerCenterSocket } = require('./controller/centerSocket');
const uploadRouter = require('./routes/index'); // Import upload route
const Modelchatuser = require('./model/model');
const path = require('path');
const moment = require('moment-timezone');
const {
  attachSocketUser,
  isPrimitiveInput,
  normalizeIdCard,
  isValidIdCard,
} = require('./middleware/auth');
require('dotenv').config();

const publicBaseUrl = (process.env.URL || 'http://localhost:5700').replace(
  /\/+$/,
  '',
);
const requestBodyLimit = process.env.REQUEST_BODY_LIMIT || '10mb';
const toPublicUploadUrl = (filename) =>
  `${publicBaseUrl}/upload/img/${encodeURIComponent(String(filename || ''))}`;

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});
io.use(attachSocketUser);

app.set('io', io); // Set io instance for access in routes
require('./store/chatIo').setIo(io);

// Connect to MongoDB
const databaseReady = connectDB();

// Middleware
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
app.use(cors());
const dangerousUploadPathPattern = /\.(?:html?|js|mjs|svg|xml)$/i;
app.use(
  '/upload',
  (req, res, next) => {
    if (dangerousUploadPathPattern.test(req.path || '')) {
      return res.status(404).json({ status: false, message: 'Not found' });
    }
    return next();
  },
  express.static(path.join(__dirname, 'upload'), {
    dotfiles: 'deny',
  }),
);
app.use(express.json({ limit: requestBodyLimit }));
app.use(express.urlencoded({ extended: true, limit: requestBodyLimit }));
app.use(morgan('dev', { skip: (req, res) =>
  res.statusCode < 400 && /^\/api\/internal\/chat\/(?:line-events|deliveries)\/claim$/.test(req.path) }));

const parseSocketPayload = (payload) => {
  if (!payload) {
    return null;
  }

  if (typeof payload === 'string') {
    try {
      return JSON.parse(payload);
    } catch (_) {
      return null;
    }
  }

  if (typeof payload === 'object') {
    return payload;
  }

  return null;
};

const emitSocketUnauthorized = (socket) => socket.emit('error', 'Unauthorized');

const getSocketAuthenticatedIdCard = (socket) => {
  const authenticatedIdCard = normalizeIdCard(socket?.data?.user?.id_card);
  return isValidIdCard(authenticatedIdCard) ? authenticatedIdCard : '';
};

const hasSocketAuthenticatedUser = (socket) =>
  Boolean(getSocketAuthenticatedIdCard(socket));

const resolveSocketAuthenticatedIdCard = (socket, candidateIdCard) => {
  const authenticatedIdCard = getSocketAuthenticatedIdCard(socket);
  if (!authenticatedIdCard) {
    return '';
  }

  if (
    candidateIdCard !== undefined &&
    candidateIdCard !== null &&
    candidateIdCard !== ''
  ) {
    if (!isPrimitiveInput(candidateIdCard)) {
      return '';
    }

    const requestedIdCard = normalizeIdCard(candidateIdCard);
    if (
      !isValidIdCard(requestedIdCard) ||
      requestedIdCard !== authenticatedIdCard
    ) {
      return '';
    }
  }

  return authenticatedIdCard;
};

const resolveSocketScopedIdCard = (socket, candidateIdCard) => {
  const authenticatedIdCard = getSocketAuthenticatedIdCard(socket);
  if (authenticatedIdCard) {
    return resolveSocketAuthenticatedIdCard(socket, candidateIdCard);
  }

  if (!isPrimitiveInput(candidateIdCard)) {
    return '';
  }

  const requestedIdCard = normalizeIdCard(candidateIdCard);
  return isValidIdCard(requestedIdCard) ? requestedIdCard : '';
};

const rejectAuthenticatedUserFromAdminSocketEvent = (socket) => {
  if (!hasSocketAuthenticatedUser(socket)) {
    return false;
  }

  emitSocketUnauthorized(socket);
  return true;
};

const getUser = async (
  page = 1,
  limit = 10,
  search = '',
  unreadOnly = false,
) => {
  const skip = +limit * +page - limit;

  const pipeline = [
    {
      $match: {
        $or: [
          { id_card: { $regex: search, $options: 'i' } },
          { sender: { $regex: search, $options: 'i' } },
        ],
      },
    },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$id_card',
        // เก็บ sender จาก role === 'user' เท่านั้น
        userSenders: {
          $push: {
            $cond: [{ $eq: ['$role', 'user'] }, '$sender', '$$REMOVE'],
          },
        },
        createdAt: { $first: '$createdAt' },
        readSA: {
          $sum: { $cond: [{ $eq: ['$status_read', 'SA'] }, 1, 0] },
        },
        readSU: {
          $sum: { $cond: [{ $eq: ['$status_read', 'SU'] }, 1, 0] },
        },
        countStatusEnd: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$role', 'admin'] },
                  { $eq: ['$status_end', 'N'] },
                ],
              },
              1,
              0,
            ],
          },
        },
        activeAdmins: {
          $push: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status_end', 'N'] },
                  { $ne: ['$nameadmin', null] },
                ],
              },
              '$nameadmin',
              '$$REMOVE',
            ],
          },
        },
      },
    },
    // Filter before pagination so the unread tab contains every red-badge chat.
    ...(unreadOnly ? [{ $match: { readSU: { $gt: 0 } } }] : []),
    {
      $addFields: {
        nameadmin: { $ifNull: [{ $arrayElemAt: ['$activeAdmins', 0] }, ''] },
        // ดึง sender จาก userSenders (เฉพาะ role === 'user')
        sender: { $ifNull: [{ $arrayElemAt: ['$userSenders', 0] }, ''] },
      },
    },
    { $project: { activeAdmins: 0, userSenders: 0 } },
  ];

  const results = await Modelchatuser.aggregate([
    ...pipeline,
    {
      $facet: {
        metadata: [{ $count: 'total' }],
        data: [
          { $sort: { createdAt: -1 } },
          { $skip: skip },
          { $limit: +limit },
        ],
      },
    },
  ]);

  const total = results[0].metadata[0] ? results[0].metadata[0].total : 0;
  const data = results[0].data.map((item) => ({
    ...item,
    createdAt: +new Date(item.createdAt),
  }));

  return {
    data,
    total,
    page: +page,
  };
};

const getCountNotReadMesssage = async () => {
  const results = await Modelchatuser.aggregate([
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$id_card',
        // เก็บ sender จาก role === 'user' เท่านั้น
        userSenders: {
          $push: {
            $cond: [{ $eq: ['$role', 'user'] }, '$sender', '$$REMOVE'],
          },
        },
        createdAt: { $first: '$createdAt' },
        readSA: {
          $sum: { $cond: [{ $eq: ['$status_read', 'SA'] }, 1, 0] },
        },
        readSU: {
          $sum: { $cond: [{ $eq: ['$status_read', 'SU'] }, 1, 0] },
        },
        countStatusEnd: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$role', 'admin'] },
                  { $eq: ['$status_end', 'N'] },
                ],
              },
              1,
              0,
            ],
          },
        },
        activeAdmins: {
          $push: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status_end', 'N'] },
                  { $ne: ['$nameadmin', null] },
                ],
              },
              '$nameadmin',
              '$$REMOVE',
            ],
          },
        },
      },
    },
    {
      $match: { readSU: { $gt: 0 } },
    },
    {
      $addFields: {
        nameadmin: { $ifNull: [{ $arrayElemAt: ['$activeAdmins', 0] }, ''] },
        sender: { $ifNull: [{ $arrayElemAt: ['$userSenders', 0] }, ''] },
      },
    },
    { $project: { activeAdmins: 0, userSenders: 0 } },
  ]);

  return results.map((item) => ({
    ...item,
    createdAt: +new Date(item.createdAt),
  }));
};

const getUserByID = async (CardID) => {
  const pipeline = [
    { $match: { id_card: CardID } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$id_card',
        // เก็บ sender จาก role === 'user' เท่านั้น
        userSenders: {
          $push: {
            $cond: [{ $eq: ['$role', 'user'] }, '$sender', '$$REMOVE'],
          },
        },
        createdAt: { $first: '$createdAt' },
        readSA: {
          $sum: { $cond: [{ $eq: ['$status_read', 'SA'] }, 1, 0] },
        },
        readSU: {
          $sum: { $cond: [{ $eq: ['$status_read', 'SU'] }, 1, 0] },
        },
        countStatusEnd: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$role', 'admin'] },
                  { $eq: ['$status_end', 'N'] },
                ],
              },
              1,
              0,
            ],
          },
        },
        activeAdmins: {
          $push: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status_end', 'N'] },
                  { $ne: ['$nameadmin', null] },
                ],
              },
              '$nameadmin',
              '$$REMOVE',
            ],
          },
        },
      },
    },
    {
      $addFields: {
        nameadmin: { $ifNull: [{ $arrayElemAt: ['$activeAdmins', 0] }, ''] },
        sender: { $ifNull: [{ $arrayElemAt: ['$userSenders', 0] }, ''] },
      },
    },
    { $project: { activeAdmins: 0, userSenders: 0 } },
  ];

  const results = await Modelchatuser.aggregate(pipeline);

  if (results.length > 0) {
    const item = results[0];
    return {
      _id: item._id,
      sender: item.sender,
      countStatusEnd: item.countStatusEnd,
      nameadmin: item.nameadmin,
      readSA: item.readSA,
      readSU: item.readSU,
      createdAt: +new Date(item.createdAt),
    };
  }
  return null;
};

const getPaginatedMessages = async (page, limit, id_card = '') => {
  const skip = +limit * +page - limit;

  // หาจำนวนข้อความทั้งหมดที่ตรงกับ id_card
  const totalMessages = await Modelchatuser.countDocuments({
    id_card: id_card,
  });

  // คำนวณจำนวนหน้าทั้งหมด
  const totalPages = Math.ceil(totalMessages / limit);

  // หาก page ที่ต้องการเกินจำนวนหน้าทั้งหมด ให้ return ค่าว่าง
  if (page > totalPages) {
    return {
      page: +page,
      limit: +limit,
      total: totalMessages,
      totalPages,
      data: [],
    };
  }

  // ค้นหาข้อความที่ตรงกับ page ปัจจุบัน
  const res = await Modelchatuser.find({ id_card: id_card })
    .skip(skip)
    .limit(limit)
    .sort({ createdAt: -1 })
    .exec();

  const results = res?.map((item, i) => ({
    rows: i + 1 + skip,
    ...item?._doc,
  }));

  return {
    page: +page,
    limit: +limit,
    total: totalMessages,
    totalPages,
    data: results,
  };
};

// Store online users
const onlineUsers = new Map();

if (centerEnabled()) registerCenterSocket(io);
else io.on('connection', (socket) => {
  // console.log('New user connected');

  socket.on('requestMessages', async () => {
    if (rejectAuthenticatedUserFromAdminSocketEvent(socket)) {
      return;
    }

    try {
      // ⚠️ FIX: Performance Issue - Limit to latest 50 messages instead of fetching ALL
      const messages = await Modelchatuser.find()
        .sort({ createdAt: -1 })
        .limit(50);
      // console.log('messages =>', messages);
      const result = messages?.map((v) => {
        return {
          _id: v._id.toString(),
          sender: v?.sender ?? '',
          message: v?.message ?? '',
          reciever: v?.reciever ?? '',
          type: v?.type ?? '',
          status_read: v?.status_read ?? '',
          status_connect: v?.status_connect ?? '',
          role: v?.role ?? '',
          id_card: v?.id_card ?? '',
          status_end: v?.status_end ?? '',
          nameadmin: v?.nameadmin ?? '',
          image:
            v?.image?.length > 0
              ? v?.image?.map((v) => toPublicUploadUrl(v))
              : [],
          createdAt: v.createdAt ?? '',
        };
      });
      socket.emit('initialMessages', result);
    } catch (error) {
      console.error('Error getting messages:', error);
    }
  });

  socket.on('getUsers', async (data) => {
    if (rejectAuthenticatedUserFromAdminSocketEvent(socket)) {
      return;
    }

    // if (!data || data === '') return;
    // console.log('getUsers Data =>', data);
    const _data = data ? JSON.parse(data) : undefined;

    try {
      const results = await getUser(
        _data ? _data?.Page : 1,
        _data?.Limit || 10,
        _data ? _data?.Search : '',
        _data?.UnreadOnly === true,
      );
      socket.emit('initialUsers', results);
    } catch (error) {
      console.error('Error getting messages:', error);
    }
  });

  socket.on('countUserSU', async () => {
    if (rejectAuthenticatedUserFromAdminSocketEvent(socket)) {
      return;
    }

    try {
      socket.emit('initialCountUserSU', {
        countDataSU: await getCountNotReadMesssage(),
      });
    } catch (error) {
      console.error('Error getting messages:', error);
    }
  });

  socket.on('getUserByID', async (data) => {
    if (!data || data === '') return;
    const _data = parseSocketPayload(data);
    const scopedIdCard = resolveSocketScopedIdCard(socket, _data?.CardID);
    if (!scopedIdCard) {
      emitSocketUnauthorized(socket);
      return;
    }

    try {
      const results = await getUserByID(scopedIdCard);
      socket.emit('initialUserByID', results);
    } catch (error) {
      console.error('Error getting messages:', error);
    }
  });

  socket.on('getStatusRead', async (data) => {
    const payload = parseSocketPayload(data);
    const scopedIdCard = resolveSocketScopedIdCard(
      socket,
      payload?.id_card ?? payload?.CardID,
    );
    if (!scopedIdCard) {
      emitSocketUnauthorized(socket);
      return;
    }

    try {
      const _countReadSA = await Modelchatuser.countDocuments({
        id_card: scopedIdCard,
        status_read: 'SA',
      });

      const results = {
        countSA: _countReadSA,
      };

      socket.emit('initialRead', results); // ส่งผลลัพธ์กลับไปยัง client ผ่าน event 'initialRead'
    } catch (error) {
      socket.emit('error', 'Error retrieving messages'); // ส่งข้อความ error กลับไปยัง client
    }
  });

  socket.on('sendMessage', createChatSendHandler({
    parsePayload: parseSocketPayload,
    resolveIdCard: resolveSocketScopedIdCard,
    unauthorized: emitSocketUnauthorized,
    save: saveMessageToDb,
    uploadUrl: toPublicUploadUrl,
    io,
    countUnread: getCountNotReadMesssage,
  })(socket));

  socket.on('read-admin', async (data) => {
    if (rejectAuthenticatedUserFromAdminSocketEvent(socket)) {
      return;
    }

    if (!data || data === '') return;
    const _data = parseSocketPayload(data);
    const scopedIdCard = resolveSocketScopedIdCard(socket, _data?.CardID);
    if (!scopedIdCard) {
      emitSocketUnauthorized(socket);
      return;
    }

    try {
      await Modelchatuser.updateMany(
        { id_card: scopedIdCard, status_read: 'SU' },
        { $set: { status_read: 'RA' } },
      );
      io.emit('initialUsers', await getUser(_data?.PageUser));
    } catch (err) {
      console.log(err);
    }
  });

  socket.on('read-user', async (data) => {
    const _data = parseSocketPayload(data);
    const authenticatedIdCard = resolveSocketAuthenticatedIdCard(
      socket,
      _data?.CardID,
    );
    if (!authenticatedIdCard) {
      emitSocketUnauthorized(socket);
      return;
    }

    try {
      await Modelchatuser.updateMany(
        { id_card: authenticatedIdCard, status_read: 'SA' },
        { $set: { status_read: 'RU' } },
      );
    } catch (err) {
      console.log(err);
    }
  });

  socket.on('viewsMessageV2', async (data) => {
    if (!data || data === '') return;
    const _data = parseSocketPayload(data);
    const scopedIdCard = resolveSocketScopedIdCard(socket, _data?.CardID);
    if (!scopedIdCard) {
      emitSocketUnauthorized(socket);
      return;
    }

    let _listMessage = [];
    //CardID

    try {
      // const messageUser = await Modelchatuser.find({
      //   id_card: _data?.CardID,
      // });

      const messageUser = await getPaginatedMessages(
        _data?.Page ?? 1,
        _data?.Limit ?? 20,
        scopedIdCard,
      );

      // _listMessage = messageUser?.map((v) => {
      _listMessage = messageUser?.data?.map((v) => {
        // console.log(v);
        return {
          rows: v.rows,
          _id: v._id.toString(),
          sender: v?.sender ?? '',
          message: v?.message ?? '',
          reciever: v?.reciever ?? '',
          type: v?.type ?? '',
          status_read: v?.status_read ?? '',
          status_connect: v?.status_connect ?? '',
          role: v?.role ?? '',
          id_card: v?.id_card ?? '',
          status_end: v?.status_end ?? '',
          nameadmin: v?.nameadmin ?? '',
          image:
            v?.image?.length > 0
              ? v?.image?.map((v) => toPublicUploadUrl(v))
              : [],
          createdAt: v.createdAt ?? '',
        };
      });

      const _resData = {
        data: _listMessage,
        total: messageUser?.total,
      };

      socket.emit('initialMessages', _resData);
    } catch (error) {
      console.error('Error saving message via socket:', error);
    }
  });

  socket.on('viewsMessageUser', async (data) => {
    const payload = parseSocketPayload(data);
    const authenticatedIdCard = resolveSocketAuthenticatedIdCard(
      socket,
      payload?.CardID,
    );
    if (!authenticatedIdCard) {
      emitSocketUnauthorized(socket);
      return;
    }

    try {
      const messageUser = await getPaginatedMessages(
        payload?.Page || 1,
        payload?.Limit || 10,
        authenticatedIdCard,
      );

      if (messageUser?.data?.length === 0) {
        socket.emit('initialMessagesUser', { message: 'ไม่พบข้อความ' });
        return;
      }

      const _listMessage = messageUser?.data?.map((v) => ({
        rows: v.rows,
        _id: v._id.toString(),
        sender: v?.sender ?? '',
        message: v?.message ?? '',
        reciever: v?.reciever ?? '',
        type: v?.type ?? '',
        status_read: v?.status_read ?? '',
        status_connect: v?.status_connect ?? '',
        role: v?.role ?? '',
        id_card: v?.id_card ?? '',
        status_end: v?.status_end ?? '',
        nameadmin: v?.nameadmin ?? '',
        image:
          v?.image?.length > 0
            ? v?.image?.map((v) => toPublicUploadUrl(v))
            : [],
        createdAt: v.createdAt ?? '',
      }));

      socket.emit('initialMessagesUser', _listMessage);
    } catch (error) {
      console.error('Error fetching messages via socket:', error);
      socket.emit('initialMessagesUser', {
        message: 'เกิดข้อผิดพลาดในการดึงข้อความ',
      });
    }
  });

  socket.on('endMessage', async (data) => {
    // This is an admin action. Admin sockets do not carry the customer's
    // id_card token, so scope the requested CardID just like other admin events.
    if (rejectAuthenticatedUserFromAdminSocketEvent(socket)) {
      return;
    }

    const _data = parseSocketPayload(data);
    const scopedIdCard = resolveSocketScopedIdCard(socket, _data?.CardID);
    if (!scopedIdCard) {
      emitSocketUnauthorized(socket);
      return;
    }

    try {
      await Modelchatuser.updateMany(
        {
          id_card: scopedIdCard,
          status_end: { $in: ['Y', 'N'] },
        },
        { $set: { status_end: 'END' } },
      );
      io.emit('initialUsers', await getUser());
    } catch (err) {
      console.error('Error fetching messages via socket:', err);
      socket.emit('initialMessagesUser', {
        message: 'เกิดข้อผิดพลาดในการดึงข้อความ',
      });
    }
  });
  //flutter

  socket.on('Timeout', () => {
    try {
      // รับเวลาปัจจุบันในเขตเวลาของประเทศไทย
      const now = moment().tz('Asia/Bangkok');
      const currentHour = now.hour(); // รับชั่วโมงในวันปัจจุบัน
      const currentMinute = now.minute(); // รับนาทีในวันปัจจุบัน
      const dayOfWeek = now.day(); // รับวันในสัปดาห์

      // console.log(`Current time: ${now.format()}`);
      // console.log(`Current hour: ${currentHour}`);
      // console.log(`Current minute: ${currentMinute}`);
      // console.log(`Day of the week: ${dayOfWeek}`);

      let cutoffHour;

      if (dayOfWeek >= 1 && dayOfWeek <= 5) {
        cutoffHour = 20; // วันจันทร์ - ศุกร์
      } else if (dayOfWeek === 0 || dayOfWeek === 6) {
        cutoffHour = 18; // วันเสาร์ - อาทิตย์
      }

      console.log(`Cutoff hour: ${cutoffHour}`);

      let result;

      // ตรวจสอบว่าชั่วโมงปัจจุบันเกินเวลาที่กำหนดหรือไม่
      if (
        currentHour > cutoffHour ||
        (currentHour === cutoffHour && currentMinute > 0)
      ) {
        result = 'หมดเวลาทำการ';
        console.log('Sending outOfWorkingHours signal');
      }

      // ส่งสัญญาณพร้อมกับตัวแปร result
      socket.emit('outOfWorkingHours', result);
    } catch (error) {
      console.error('Error in Timeout event:', error);
      socket.emit('error', 'Error during time check');
    }
  });

  // 1. รับสถานะ Online จาก Flutter
  socket.on('user_online', (data) => {
    const authenticatedIdCard = resolveSocketAuthenticatedIdCard(
      socket,
      data?.CardID,
    );
    if (!authenticatedIdCard) {
      emitSocketUnauthorized(socket);
      return;
    }

    const onlinePayload = { CardID: authenticatedIdCard, role: 'user' };
    onlineUsers.set(socket.id, onlinePayload);
    console.log(`User Online: ${authenticatedIdCard}, Socket: ${socket.id}`);

    // แจ้งทุกคนว่า User นี้ Online
    io.emit('update_user_status', {
      CardID: authenticatedIdCard,
      status: 'online',
    });

    // ⚠️ เพิ่ม: ส่งสถานะของคน 'อื่น' (รวมถึงตัวเองใน device อื่น) ที่ Online อยู่แล้ว
    onlineUsers.forEach((value, key) => {
      socket.emit('update_user_status', {
        CardID: value.CardID,
        status: 'online',
      });
    });
  });
  // 2. รับสถานะ Offline (เมื่อพับจอ)
  socket.on('user_offline', (data) => {
    const authenticatedIdCard = resolveSocketAuthenticatedIdCard(
      socket,
      data?.CardID,
    );
    if (!authenticatedIdCard) {
      emitSocketUnauthorized(socket);
      return;
    }

    onlineUsers.delete(socket.id);
    console.log(`User Offline: ${authenticatedIdCard}`);
    io.emit('update_user_status', {
      CardID: authenticatedIdCard,
      status: 'offline',
    });
  });
  // 3. จัดการ Disconnect (Internet หลุด / ปิดแอปแบบ Kill Process)
  socket.on('disconnect', () => {
    const user = onlineUsers.get(socket.id);
    if (user) {
      onlineUsers.delete(socket.id);
      console.log(`User Disconnected: ${user.CardID}`);
      io.emit('update_user_status', { CardID: user.CardID, status: 'offline' });
    }
  });
});

// Use upload route
app.use(require('./routes/mobile-center'));
app.use(uploadRouter);

// Load routes dynamically
readdirSync('./routes').map((file) => {
  if (file !== 'index.js' && file !== 'mobile-center.js') {
    // Skip the upload route file
    app.use(require(`./routes/${file}`));
  }
});

app.use((error, _req, res, next) => {
  if (error?.type === 'entity.too.large' || error?.status === 413) {
    return res.status(413).json({
      status: false,
      message: `Request payload is too large. Limit is ${requestBodyLimit}.`,
    });
  }

  if (error?.type === 'entity.parse.failed' || error instanceof SyntaxError) {
    return res.status(400).json({
      status: false,
      message: 'Invalid request payload',
    });
  }

  if (error) {
    console.error('Unhandled chat server error:', error);
    return res.status(500).json({
      status: false,
      message: 'Internal server error',
    });
  }

  return next();
});

const PORT = process.env.PORT || 5700;
databaseReady.then(async () => {
  if (centerEnabled()) await getCenter().initialize();
  if (centerEnabled()) require('./services/armaBot').startArmaBotWorker();
  server.listen(PORT, () => console.log(`Server is running on port ${PORT}; Chat Center: ${centerEnabled()}`));
}).catch(error => {
  console.error('Chat startup failed', error.name);
  process.exitCode = 1;
});
