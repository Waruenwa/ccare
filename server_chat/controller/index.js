const Modelchatuser = require('../model/model');
const { saveMessageToDb } = require('./saveMsgToDb');
const fs = require('fs');
const path = require('path');
const {
  isPrimitiveInput,
  normalizeIdCard,
  isValidIdCard,
} = require('../middleware/auth');

const getAuthorizedIdCardFromRequest = (req, res) => {
  const authenticatedIdCard = normalizeIdCard(req.user?.id_card);
  if (!isValidIdCard(authenticatedIdCard)) {
    res.status(401).json({ status: false, message: 'Unauthorized' });
    return null;
  }

  if (req.query?.id_card !== undefined) {
    if (!isPrimitiveInput(req.query.id_card)) {
      res
        .status(400)
        .json({ status: false, message: 'รูปแบบเลขบัตรประชาชนไม่ถูกต้อง' });
      return null;
    }

    const requestedIdCard = normalizeIdCard(req.query.id_card);
    if (!isValidIdCard(requestedIdCard)) {
      res
        .status(400)
        .json({ status: false, message: 'รูปแบบเลขบัตรประชาชนไม่ถูกต้อง' });
      return null;
    }

    if (requestedIdCard !== authenticatedIdCard) {
      res.status(403).json({
        status: false,
        message: 'ไม่มีสิทธิ์เข้าถึงข้อมูลการสนทนาของผู้ใช้อื่น',
      });
      return null;
    }
  }

  return authenticatedIdCard;
};

const normalizePositiveInteger = (value, fallback, max) => {
  const parsed = Number.parseInt(String(value ?? fallback), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.min(parsed, max);
};

const getAuthorizedIdCardFromBody = (req, res) => {
  const authenticatedIdCard = normalizeIdCard(req.user?.id_card);
  if (!isValidIdCard(authenticatedIdCard)) {
    res.status(401).json({ status: false, message: 'Unauthorized' });
    return null;
  }

  if (req.body?.id_card !== undefined) {
    if (!isPrimitiveInput(req.body.id_card)) {
      res
        .status(400)
        .json({ status: false, message: 'รูปแบบเลขบัตรประชาชนไม่ถูกต้อง' });
      return null;
    }

    const requestedIdCard = normalizeIdCard(req.body.id_card);
    if (!isValidIdCard(requestedIdCard)) {
      res
        .status(400)
        .json({ status: false, message: 'รูปแบบเลขบัตรประชาชนไม่ถูกต้อง' });
      return null;
    }

    if (requestedIdCard !== authenticatedIdCard) {
      res.status(403).json({
        status: false,
        message: 'ไม่มีสิทธิ์เข้าถึงข้อมูลการสนทนาของผู้ใช้อื่น',
      });
      return null;
    }
  }

  return authenticatedIdCard;
};

module.exports.getAllMessages = async (req, res) => {
  try {
    const idCard = getAuthorizedIdCardFromRequest(req, res);
    if (!idCard) {
      return;
    }

    const messages = await Modelchatuser.find({ id_card: idCard })
      .sort({ createdAt: -1 })
      .limit(100);
    res.json(messages);
  } catch (error) {
    res.status(500).send('Error retrieving messages');
  }
};

module.exports.saveMessage = async (req, res) => {
  try {
    const authenticatedIdCard = getAuthorizedIdCardFromBody(req, res);
    if (!authenticatedIdCard) {
      return;
    }

    const data = {
      ...req.body,
      id_card: authenticatedIdCard,
    };
    const result = await saveMessageToDb(data);
    res.status(201).json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ status: false, message: 'Error saving message' });
  }
};

module.exports.UploadImage = async (req, res) => {
  const io = req.app.get('io'); // Access the Socket.io instance

  if (req.files && req.files.length > 0) {
    const filenames = req.files.map((file) => file.filename);
    const _id = req.body._id || null;
    if (_id !== '' && _id !== null && !_id) {
      const _ObjCreateSaleHome = await Modelchatuser.findOne({ _id: _id });
      if (_ObjCreateSaleHome && _ObjCreateSaleHome.image.length > 0) {
        for (const _ItemImg of _ObjCreateSaleHome.image) {
          const _path = path.join(__dirname, '..', 'upload', 'img', _ItemImg);
          try {
            fs.unlinkSync(_path);
            console.log(`File ${_path} has been deleted.`);
          } catch (err) {
            console.log(err);
          }
        }
      }
    }

    // Emit the uploaded images to connected clients
    io.emit('newImages', {
      status: true,
      message: 'อัพโหลดรูปภาพสำเร็จ',
      data: { selectedImages: filenames },
    });

    return res.status(200).json({
      status: true,
      message: 'อัพโหลดรูปภาพสำเร็จ',
      data: { selectedImages: filenames },
    });
  } else {
    return res.status(400).json({
      status: false,
      message: 'ไม่พบรูปภาพที่อัพโหลด',
    });
  }
};

// module.exports.getUsers = async (req, res) => {
//   try {
//     const getUser = await Modelchatuser.aggregate([
//       {
//         $group: {
//           _id: '$id_card',
//           // nameadmin: { $first: '$nameadmin' },
//         },
//       },
//     ]);

//     const results = await Promise.all(
//       getUser?.map(async (item) => {
//         const _getDetailUser = await Modelchatuser.findOne({
//           id_card: item._id,
//         });

//         return {
//           _id: item._id,
//           status_connect: _getDetailUser?.status_connect,
//           sender: _getDetailUser?.sender,
//         };
//       })
//     );

//     return res.status(200).json(results);
//   } catch (err) {
//     res.status(500).json({ message: err?.message });
//   }
// };
module.exports.getUsers = async (req, res) => {
  try {
    const idCard = getAuthorizedIdCardFromRequest(req, res);
    if (!idCard) {
      return;
    }

    // ใช้ Aggregation ดึงข้อมูลล่าสุดของแต่ละ user ใน query เดียว
    const results = await Modelchatuser.aggregate([
      { $match: { id_card: idCard } },
      { $sort: { createdAt: -1 } }, // เรียงข้อมูลล่าสุดก่อน
      {
        $group: {
          _id: '$id_card',
          status_connect: { $first: '$status_connect' },
          sender: { $first: '$sender' },
          // เก็บข้อมูล field อื่นๆ ที่ต้องการล่าสุดที่นี่
        },
      },
      {
        $project: {
          _id: 1, // id_card
          status_connect: 1,
          sender: 1,
        },
      },
    ]);

    return res.status(200).json(results);
  } catch (_err) {
    return res.status(500).json({
      status: false,
      message: 'Error retrieving messages',
    });
  }
};

module.exports.getStatusEND = async (req, res) => {
  try {
    const id_card = getAuthorizedIdCardFromRequest(req, res);
    if (!id_card) {
      return;
    }

    const messages = await Modelchatuser.aggregate([
      { $match: { id_card: id_card, status_end: { $in: ['Y', 'N', 'END'] } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$id_card',
          latestMessage: { $first: '$$ROOT' },
        },
      },
      {
        $project: {
          _id: 0,
          id_card: '$_id',
          status_end: '$latestMessage.status_end',
          createdAt: '$latestMessage.createdAt',
        },
      },
    ]);

    if (messages.length === 0) {
      return res.status(404).json({
        status: false,
        message: 'ไม่พบข้อความสำหรับผู้ใช้นี้',
      });
    }

    return res.json({
      status: 200,
      results: messages,
    });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: 'Error retrieving messages',
    });
  }
};

const getPaginatedMessages = async (page, limit, id_card) => {
  const skip = (page - 1) * limit;

  // หาจำนวนข้อความทั้งหมดสำหรับ id_card นี้
  const totalMessages = await Modelchatuser.countDocuments({
    id_card: id_card,
  });

  // คำนวณจำนวนหน้าทั้งหมด
  const totalPages = Math.ceil(totalMessages / limit);

  // หากไม่มีข้อความหรือ page เกินจำนวนหน้าที่มี
  if (page > totalPages) {
    return { totalMessages, totalPages, messages: [] };
  }

  // ดึงข้อมูลตาม page, limit, และ id_card ที่กำหนด
  const messages = await Modelchatuser.find({ id_card: id_card })
    .skip(skip)
    .limit(limit)
    .sort({ createdAt: -1 })
    .exec();

  // เพิ่มลำดับที่ให้กับแต่ละข้อความ โดยลำดับอยู่บนสุด
  const messagesWithIndex = messages.map((message, index) => ({
    sequence: skip + index + 1, // ลำดับที่
    ...message._doc, // ข้อมูลอื่นๆ ของ message
  }));

  return { totalMessages, totalPages, messages: messagesWithIndex };
};

module.exports.getPageMessages = async (req, res) => {
  try {
    const id_card = getAuthorizedIdCardFromRequest(req, res);
    if (!id_card) {
      return;
    }

    const page = normalizePositiveInteger(req.query?.page, 1, 100000);
    const limit = normalizePositiveInteger(req.query?.limit, 10, 100);
    const { totalMessages, totalPages, messages } = await getPaginatedMessages(
      page,
      limit,
      id_card,
    );

    if (messages.length === 0) {
      return res.status(404).json({
        status: false,
        message: 'ไม่พบข้อความ',
      });
    }

    return res.json({
      page,
      limit,
      totalMessages,
      totalPages,
      messages,
    });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: 'Error retrieving messages',
    });
  }
};

module.exports.getStatusSendAdmin = async (req, res) => {
  try {
    const id_card = getAuthorizedIdCardFromRequest(req, res);
    if (!id_card) {
      return;
    }

    const messages = await Modelchatuser.find({
      id_card: id_card,
      status_read: 'SA',
    });
    const countSA = messages.length;

    return res.json({
      status: 200,
      totalSA: countSA,
      results: messages,
    });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: 'Error retrieving messages',
    });
  }
};

module.exports.UploadImage = async (req, res) => {
  const io = req.app.get('io');

  if (!req.files || req.files.length === 0) {
    return res.status(400).json({
      status: false,
      message:
        '\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e44\u0e1f\u0e25\u0e4c\u0e17\u0e35\u0e48\u0e2d\u0e31\u0e1b\u0e42\u0e2b\u0e25\u0e14',
    });
  }

  const filenames = req.files.map((file) => file.filename);
  const { enabled, getCenter } = require('../services/chatCenter');
  if (enabled()) {
    try {
      const ownerId = normalizeIdCard(req.user?.id_card);
      if (!isValidIdCard(ownerId)) return res.status(401).json({ error: 'Unauthorized' });
      await getCenter().registerUploads(req.files, ownerId);
      return res.json({ status: true, message: 'อัปโหลดสำเร็จ', data: { selectedImages: filenames } });
    } catch (_) { return res.status(500).json({ error: 'Upload metadata failed' }); }
  }
  const _id = req.body._id || null;
  if (_id !== '' && _id !== null && !_id) {
    const _ObjCreateSaleHome = await Modelchatuser.findOne({ _id: _id });
    if (_ObjCreateSaleHome && _ObjCreateSaleHome.image.length > 0) {
      for (const _ItemImg of _ObjCreateSaleHome.image) {
        const _path = path.join(__dirname, '..', 'upload', 'img', _ItemImg);
        try {
          fs.unlinkSync(_path);
          console.log(`File ${_path} has been deleted.`);
        } catch (err) {
          console.log(err);
        }
      }
    }
  }

  io.emit('newImages', {
    status: true,
    message: '\u0e2d\u0e31\u0e1b\u0e42\u0e2b\u0e25\u0e14\u0e44\u0e1f\u0e25\u0e4c\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08',
    data: { selectedImages: filenames },
  });

  return res.status(200).json({
    status: true,
    message: '\u0e2d\u0e31\u0e1b\u0e42\u0e2b\u0e25\u0e14\u0e44\u0e1f\u0e25\u0e4c\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08',
    data: { selectedImages: filenames },
  });
};

module.exports.getPageMessages = async (req, res) => {
  try {
    const id_card = getAuthorizedIdCardFromRequest(req, res);
    if (!id_card) {
      return;
    }

    const page = normalizePositiveInteger(req.query?.page, 1, 100000);
    const limit = normalizePositiveInteger(req.query?.limit, 10, 100);
    const { totalMessages, totalPages, messages } = await getPaginatedMessages(
      page,
      limit,
      id_card,
    );

    return res.json({
      page,
      limit,
      totalMessages,
      totalPages,
      messages,
    });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: 'Error retrieving messages',
    });
  }
};
