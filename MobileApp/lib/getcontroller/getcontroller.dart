import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'package:flutter/material.dart';
import 'package:get/get.dart';

import 'package:mobile_chaseapp/controller/getdate_server.dart';
import 'package:mobile_chaseapp/model/chat_model.dart';
import 'package:mobile_chaseapp/utils/key_storage.dart';

import 'package:shared_preferences/shared_preferences.dart';
import 'package:socket_io_client/socket_io_client.dart' as IO;
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:mobile_chaseapp/services/authenticated_http_client.dart';
import 'package:mobile_chaseapp/services/base_service.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';
import 'package:mobile_chaseapp/services/chat_send_service.dart';
import 'package:path/path.dart' as path;

const Set<String> _allowedChatUploadExtensions = {
  'pdf',
  'jpg',
  'jpeg',
  'png',
};

const String _invalidChatUploadMessage =
    'อนุญาตให้อัปโหลดเฉพาะไฟล์ .pdf, .jpg, .jpeg หรือ .png เท่านั้น';

class ChatController extends GetxController {
  RxList<ChatMessage> messages = <ChatMessage>[].obs;
  Rx<StatusSendAdminModel> statusSendAdmin = StatusSendAdminModel().obs;
  Rx<ChatModel> chat = ChatModel().obs;
  Rx<int> countSA = (0).obs;
  Rx<int> countSU = (0).obs;
  IO.Socket? _socket;
  IO.Socket get socket => _socket!;
  bool get isSocketConnected => _socket?.connected == true;
  final conversationMode = 'AI'.obs;
  final assignedName = RxnString();
  final botReplying = false.obs;
  final sessionReady = false.obs;
  final sessionError = RxnString();
  final activeConversationId = RxnString();
  Timer? _sessionTimer;
  bool _sessionLoading = false;
  String? _sessionStatus;
  final connectionStatus = 'กำลังเชื่อมต่อแชท'.obs;
  final List<Worker> _workers = [];
  bool _connecting = false;
  bool _closed = false;
  bool _loadingHistory = false;
  String? _historyAnchor;
  final Map<String, String> _pendingRequestIds = {};
  Rx<ScrollController> scoll = ScrollController().obs;
  Rx<TextEditingController> messageController = TextEditingController().obs;
  Rx<String?> name = Rx<String?>(null);
  Rx<String?> role = Rx<String?>(null);
  Rx<String?> idcard = Rx<String?>(null);
  Rx<String?> statusRead = Rx<String?>(null);
  RxList<File> selectedImages = <File>[].obs;
  RxInt readuser = 0.obs;
  var isOutOfWorkingHours = false.obs;
  Rx<DateTime?> lastSentDate = Rx<DateTime?>(null);
  var lastStatusEnd = ''.obs;
  int firstTimeLoaded = 0;
  Rx<bool> isOnChat = (false).obs;
  Rx<AppLifecycleState> appLifecycleState = AppLifecycleState.resumed.obs;
  Rx<int> pageIndex = 0.obs;

  final DateServerController dateController = DateServerController();
  final AuthenticatedHttpClient client = AuthenticatedHttpClient();
  var dateServer = ''.obs;

  bool isChatRoom = false;

  String _messageKey(ChatMessage message) {
    final id = message.id?.trim();
    if (id != null && id.isNotEmpty) {
      return 'id:$id';
    }

    final imageKey = (message.image ?? const <String>[]).join(',');
    return [
      message.createdAt ?? '',
      message.sender ?? '',
      message.receiver ?? '',
      message.role ?? '',
      message.type ?? '',
      message.message ?? '',
      imageKey,
    ].join('|');
  }

  List<ChatMessage> _dedupeMessages(Iterable<ChatMessage> items) {
    final Map<String, ChatMessage> byKey = {};
    for (final item in items) {
      byKey[_messageKey(item)] = item;
    }
    return byKey.values.toList();
  }

  void _upsertMessage(ChatMessage incomingMessage) {
    final incomingKey = _messageKey(incomingMessage);
    final index = messages.indexWhere(
      (existingMessage) => _messageKey(existingMessage) == incomingKey,
    );

    if (index >= 0) {
      messages[index] = incomingMessage;
    } else {
      messages.add(incomingMessage);
    }
  }

  void _mergeMessages(Iterable<ChatMessage> incomingMessages) {
    if (incomingMessages.isEmpty) {
      return;
    }

    messages.value = _dedupeMessages([
      ...messages,
      ...incomingMessages,
    ]);
  }

  @override
  void onInit() {
    super.onInit();
    _workers.add(ever(idcard, (_) {
      if (idcard.value != null && isSocketConnected) {
        userOnline();
        setMessageV2();
      }
    }));

    _workers.add(ever(appLifecycleState, (state) {
      if (state == AppLifecycleState.resumed) {
        if (!isSocketConnected) {
          connectSocket();
        } else {
          userOnline();
          setMessageV2();
        }
      } else if (state == AppLifecycleState.inactive ||
          state == AppLifecycleState.paused) {
        // print('App paused/inactive');
        userOffline(); // Tell server user is offline
      }
    }));
    _initializeChat();
  }

  Future<void> _initializeChat() async {
    await fetchUserProfile();
    if (_closed) return;
    if (isOnChat.value)
      await startBotSession();
    else
      await refreshBotSession();
    await connectSocket();
    if (_closed) return;
    _sessionTimer =
        Timer.periodic(const Duration(seconds: 3), (_) => refreshBotSession());
    getMessagePagination();
    getStatusSendAdmin();
    try {
      final serverDate = await dateController.fetchDateServer();
      final parsed = DateTime.tryParse(serverDate.data ?? '');
      if (!_closed && parsed != null) {
        lastSentDate.value = DateTime(parsed.year, parsed.month, parsed.day);
      }
    } catch (_) {
      // An unavailable date endpoint must not prevent chat startup.
    }
  }

  @override
  void onClose() {
    _closed = true;
    _sessionTimer?.cancel();
    userOffline();
    for (final worker in _workers) {
      worker.dispose();
    }
    _socket?.dispose();
    _socket = null;
    messageController.value.dispose();
    scoll.value.dispose();
    super.onClose();
  }

  void setIsOnChat(bool isOnChat) {
    this.isOnChat.value = isOnChat;
    if (isOnChat && idcard.value != null) startBotSession();
    if (isOnChat && isSocketConnected) setMessageV2();
  }

  void _applyBotSession(Map<String, dynamic> data) {
    if (!['AI', 'DETAILS', 'HUMAN'].contains(data['mode']) ||
        data['status'] is! String) {
      throw const FormatException('Invalid chat session');
    }
    conversationMode.value = data['mode'] as String? ?? 'AI';
    activeConversationId.value = data['conversationId'] as String?;
    assignedName.value = data['assignedName'] as String?;
    botReplying.value = data['replying'] == true;
    _sessionStatus = data['status'] as String?;
    sessionReady.value = true;
    sessionError.value = null;
  }

  void _botSessionFailed() {
    if (_closed) return;
    sessionReady.value = false;
    botReplying.value = false;
    sessionError.value =
        'เชื่อมต่อบริการผู้ช่วยไม่ได้ จึงยังยืนยันไม่ได้ว่าน้อง C พร้อมตอบ';
  }

  Future<void> startBotSession() async {
    try {
      final response = await client.postJson(
        '${BaseService().domainChat}chat/start',
        {'sender': name.value},
      ).timeout(const Duration(seconds: 12));
      if (response.statusCode == 200 && !_closed) {
        _applyBotSession(jsonDecode(response.body) as Map<String, dynamic>);
      } else {
        _botSessionFailed();
      }
    } catch (_) {
      _botSessionFailed();
    }
  }

  Future<void> refreshBotSession() async {
    if (_sessionLoading || _closed || idcard.value == null) return;
    _sessionLoading = true;
    try {
      final response = await client
          .getUri('${BaseService().domainChat}chat/session')
          .timeout(const Duration(seconds: 12));
      if (response.statusCode == 200 && !_closed) {
        _applyBotSession(jsonDecode(response.body) as Map<String, dynamic>);
      } else {
        _botSessionFailed();
      }
    } catch (_) {
      _botSessionFailed();
    } finally {
      _sessionLoading = false;
    }
  }

  Future<void> selectService(String text) async {
    if (!sessionReady.value) throw Exception('กำลังโหลดบริการ กรุณารอสักครู่');
    if (_sessionStatus == 'CLOSED') await startBotSession();
    await sendMessage(ChatMessage(
      sender: name.value,
      message: text,
      receiver: 'admin',
      type: 'text',
      statusRead: 'SU',
      statusConnect: 'U',
      idCard: idcard.value,
      role: 'user',
      statusEnd: 'Y',
    ));
  }

  Future<void> fetchUserProfile() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      name.value = prefs.getString(KeyStorage.name);

      // Read sensitive data from SecureStorage
      final secureStorage = SecureStorageService();
      idcard.value = await secureStorage.getIdCard();

      final dateString = prefs.getString(KeyStorage.lastSentDate);
      if (dateString != null) {
        lastSentDate.value = DateTime.parse(dateString);
      } else {
        lastSentDate.value = null;
      }
      getStatusSendAdmin();
    } catch (error) {
// print(error);
    }
  }

  Future<void> connectSocket() async {
    if (_connecting || _closed || isSocketConnected) return;
    _connecting = true;
    connectionStatus.value = 'กำลังเชื่อมต่อแชท';
    _socket?.dispose();

    // Socket.IO ต้องใช้ URL ไม่มี / ต่อท้าย และระบุ path
    String? token;
    try {
      token = await SecureStorageService().getToken();
    } catch (_) {
      _connecting = false;
      if (!_closed) connectionStatus.value = 'อ่านบัญชีผู้ใช้ไม่สำเร็จ';
      return;
    }
    _connecting = false;
    if (_closed) return;
    if (token == null || token.isEmpty) {
      connectionStatus.value = 'กรุณาเข้าสู่ระบบเพื่อใช้แชท';
      return;
    }
    final baseService = BaseService();
    _socket = IO.io(baseService.chatSocketOrigin, <String, dynamic>{
      'path': baseService.chatSocketPath,
      'transports': ['websocket'],
      'autoConnect': false,
      'pingInterval': 25000,
      'pingTimeout': 60000,
      'reconnect': true,
      'reconnectAttempts': 5,
      'reconnectDelay': 2000,
      'forceNew': true, // Create a new connection instance
      'auth': {
        'token': token,
        'tokenmobile': token,
      },
      'extraHeaders': {
        'Authorization': 'Bearer $token',
        'tokenmobile': token,
      },
    });

    socket.onConnect((_) {
      connectionStatus.value = 'เชื่อมต่อแชทแล้ว';
      userOnline(); // Try to send online status immediately

      if (idcard.value != null) {
        setMessageV2();
      }
    });

    socket.onDisconnect((_) {
      if (!_closed) {
        connectionStatus.value = 'แชทขาดการเชื่อมต่อ กำลังเชื่อมต่อใหม่';
      }
    });

    socket.on('initialMessagesUser', (data) {
      try {
        if (data is! List) return;
        _mergeMessages(
          data.map((json) => ChatMessage.fromJson(json)).toList(),
        );
        // The welcome reply is stored by the backend once per conversation.
// print('Initial messages : ${messages.length}');
      } catch (e) {
// print('Error decoding initial messages: $e');
      }
    });

    socket.on('initialUsers', (data) {
      try {
// print('initialUsers $data');
        List dataUsers = data ?? [];
        if (dataUsers.isNotEmpty) {
          int readSA = 0;
          for (int index = 0; index != dataUsers.length; index++) {
            Map<String, dynamic> jsonMessage = dataUsers[index];

            if (isOnChat.value) {
              for (int i = 0; i < messages.length; i++) {
                // Create a new ChatMessage with updated statusRead
                if (messages[i].statusRead == "SA" &&
                    jsonMessage['readSA'] == 0 &&
                    jsonMessage['_id'] == idcard.value) {
                  messages[i] = messages[i].copyWith(statusRead: "RA");
                  updateStatusRead();
                }

                if (messages[i].statusRead == "SU" &&
                    jsonMessage['readSU'] == 0 &&
                    jsonMessage['_id'] == idcard.value) {
                  messages[i] = messages[i].copyWith(statusRead: "RU");
                  updateStatusRead();
                }
              }
            }

            if (jsonMessage['_id'] == idcard.value) {
              readSA += jsonMessage['readSA'] as int;
              countSA.refresh();
            }
          }
          countSA.value = readSA;
          countSA.refresh();
          messages.refresh();
        }
      } catch (e) {
// print(e);
      }
    });

    socket.on('receiveMessage', (data) {
// print('Data received: $data'); // แสดงข้อมูลที่ได้รับ

      try {
        var message = ChatMessage.fromJson(json.decode(data));
        if (message.idCard == idcard.value) {
          if (isOnChat.value) {
            for (int i = 0; i < messages.length; i++) {
              // Create a new ChatMessage with updated statusRead

              if (messages[i].statusRead == "SA") {
                messages[i] = messages[i].copyWith(statusRead: "RA");
                updateStatusRead();
              }

              // if (messages[i].statusRead == "SU") {
              //   messages[i] = messages[i].copyWith(statusRead: "RU");
              //   updateStatusRead();
              // }
            }
          }

          _upsertMessage(message);
          messages.refresh();
// print('Message : ${messages.length}');
// print('Message received: ${message.message}');
        } // แสดงข้อความที่รับ
      } catch (e) {
// print('Error decoding message: $e');
      }
    });

    // ฟังเหตุการณ์ Timeout จากเซิร์ฟเวอร์
    socket.on('outOfWorkingHours', (data) async {
// print('Received outOfWorkingHours signal: $data');
      isOutOfWorkingHours.value = data == 'หมดเวลาทำการ';
      if (data == 'หมดเวลาทำการ') {
        await sendMessageWithTimeoutCheck();
      }
    });

    socket.onConnectError((error) {
      connectionStatus.value = 'เชื่อมต่อแชทไม่สำเร็จ กรุณาตรวจสอบเครือข่าย';
    });

    socket.onConnectTimeout((_) {
      connectionStatus.value = 'เชื่อมต่อแชทหมดเวลา';
    });
    socket.connect();
  }

  void userOnline() {
    if (idcard.value != null && isSocketConnected) {
      socket.emit('user_online', {'CardID': idcard.value, 'role': 'user'});
    }
  }

  void userOffline() {
    if (idcard.value != null && isSocketConnected) {
      socket.emit('user_offline', {'CardID': idcard.value, 'role': 'user'});
    }
  }

  void setMessageV2() {
    if (!isSocketConnected || idcard.value == null) return;
    updateStatusRead();
    socket.emit('viewsMessageUser', {'CardID': idcard.value});
  }

  Future<void> sendMessage(ChatMessage message) async {
    if (message.role != 'user' ||
        idcard.value == null ||
        message.idCard != idcard.value) {
      throw Exception('ไม่สามารถส่งข้อความด้วยบัญชีนี้ได้');
    }
    if (_sessionStatus == 'CLOSED') await startBotSession();
    final sender = ChatSendService(
      isConnected: () => isSocketConnected,
      emit: (payload, acknowledge) => socket.emitWithAck(
        'sendMessage',
        json.encode(payload),
        ack: acknowledge,
      ),
    );
    final payload = message.toJson();
    final signature = json.encode(payload);
    if (_pendingRequestIds.length > 20) {
      _pendingRequestIds.remove(_pendingRequestIds.keys.first);
    }
    payload['clientMessageId'] = message.clientMessageId ??
        _pendingRequestIds.putIfAbsent(
            signature,
            () => List.generate(
                24,
                (_) => Random.secure()
                    .nextInt(256)
                    .toRadixString(16)
                    .padLeft(2, '0')).join());
    final saved = await sender.send(payload);
    _pendingRequestIds.remove(signature);
    if (_closed) return;
    _upsertMessage(ChatMessage.fromJson(saved));
    updateStatusRead();
    await refreshBotSession();
  }

  Future<List<String>> uploadImages(List<File> imageFiles) async {
    if (imageFiles.isEmpty) {
      return [];
    }
    if (!isSocketConnected) throw Exception('กรุณารอเชื่อมต่อแชทก่อนแนบไฟล์');
    if (imageFiles.length > 10) {
      throw Exception('เลือกได้ไม่เกิน 10 ไฟล์ต่อครั้ง');
    }
    for (final file in imageFiles) {
      if (await file.length() > 30 * 1024 * 1024) {
        throw Exception('แต่ละไฟล์ต้องมีขนาดไม่เกิน 30 MB');
      }
    }

    final request = http.MultipartRequest(
      'POST',
      Uri.parse('${BaseService().domainChat}upload/img'),
    );
    for (final imageFile in imageFiles) {
      final fileExtension =
          path.extension(imageFile.path).replaceFirst('.', '').toLowerCase();

      if (!_allowedChatUploadExtensions.contains(fileExtension)) {
        throw Exception(_invalidChatUploadMessage);
      }

      request.files.add(
        await http.MultipartFile.fromPath('image', imageFile.path),
      );
    }

    final response =
        await client.send(request).timeout(const Duration(seconds: 60));
    final responseBody = await response.stream.bytesToString();

    dynamic responseData;
    try {
      responseData = responseBody.isEmpty ? null : jsonDecode(responseBody);
    } catch (_) {
      responseData = null;
    }

    final message = responseData is Map<String, dynamic> &&
            responseData['message'] is String &&
            (responseData['message'] as String).trim().isNotEmpty
        ? (responseData['message'] as String).trim()
        : response.statusCode == 413
            ? 'ไฟล์รูปมีขนาดใหญ่เกินกำหนด กรุณาเลือกรูปที่เล็กลงแล้วลองใหม่อีกครั้ง'
            : '\u0e44\u0e21\u0e48\u0e2a\u0e32\u0e21\u0e32\u0e23\u0e16\u0e2d\u0e31\u0e1b\u0e42\u0e2b\u0e25\u0e14\u0e44\u0e1f\u0e25\u0e4c\u0e44\u0e14\u0e49 \u0e01\u0e23\u0e38\u0e13\u0e32\u0e25\u0e2d\u0e07\u0e43\u0e2b\u0e21\u0e48\u0e2d\u0e35\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07';

    if (response.statusCode != 200) {
      throw Exception(message);
    }

    if (responseData is! Map<String, dynamic> ||
        responseData['status'] != true) {
      throw Exception(message);
    }

    final data = responseData['data'];
    if (data is! Map<String, dynamic>) {
      throw Exception(
        '\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e44\u0e1f\u0e25\u0e4c\u0e17\u0e35\u0e48\u0e2d\u0e31\u0e1b\u0e42\u0e2b\u0e25\u0e14',
      );
    }

    final selectedImages = data['selectedImages'];
    if (selectedImages is! List) {
      throw Exception(
        '\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e44\u0e1f\u0e25\u0e4c\u0e17\u0e35\u0e48\u0e2d\u0e31\u0e1b\u0e42\u0e2b\u0e25\u0e14',
      );
    }

    return selectedImages.map((image) => image.toString()).toList();
  }

  void updateStatusRead() {
    if (!isOnChat.value) return;
    if (idcard.value != null && isSocketConnected) {
      try {
        // ส่งข้อมูล id_card ไปยังเซิร์ฟเวอร์
        socket.emit('read-user', json.encode({'CardID': idcard.value}));
        // setMessageV2();

        countSA.value = 0;
        countSA.refresh();
      } catch (e) {
// print('Error updating status read: $e');
      }
    } else {
// print('No id_card available');
    }
  }

  //ฟังชั่นดึงข้อมูล สเตตัส
  Future<String> getCurrentStatusEnd() async {
// print(firstTimeLoaded);
    if (idcard.value == null) return '';

    final url = '${BaseService().domainChat}getstatusend';

    try {
      final response = await client.getUri(url);

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);

        // ตรวจสอบว่ามีรายการใน results หรือไม่
        if (data['results'].isNotEmpty) {
          // ตรวจสอบค่าของ status_end จากข้อมูลที่ได้รับ
          return data['results'][0]['status_end'] ?? '';
        } else {
          // ไม่พบรายการ
          return '';
        }
      } else {
// print('Failed to load status end: ${response.statusCode}');
        return '';
      }
    } catch (e) {
// print('Error checking status end: $e');
      return '';
    }
  }

  Future<bool> handleSendWelcomeMessage() async {
    String currentStatusEnd = await getCurrentStatusEnd();

    if (currentStatusEnd == 'END' && lastStatusEnd.value != 'END') {
      sendWelcomeMessage();
      lastStatusEnd.value = 'END'; // อัปเดตสถานะล่าสุดหลังจากส่งข้อความ
      return true; // ส่งข้อความต้อนรับแล้ว
    } else if (currentStatusEnd == 'N') {
      lastStatusEnd.value = 'N'; // อัปเดตสถานะล่าสุดหากไม่เป็น 'Y'
    } else {
      lastStatusEnd.value = currentStatusEnd;
    }
    return false; // ไม่ได้ส่งข้อความ
  }

  void sendWelcomeMessage() {
    startBotSession();
  }

  void sendWelcomeMessageNotSave() {
    if (messages.any((message) => message.id == 'local:welcome')) return;
    var now = DateTime.now();
    var utcTime = now.toUtc();
    var formattedDate = utcTime.toIso8601String();
    var welcomeMessage01 = ChatMessage(
      id: 'local:welcome',
      sender: 'auto',
      receiver: name.value,
      message:
          'สวัสดีคุณ ${name.value} น้อง C ยินดีให้บริการค่ะ เลือกหัวข้อ หรือพิมพ์คำถามได้เลยค่ะ',
      type: 'text',
      statusRead: 'RU',
      statusConnect: 'U',
      statusEnd: 'Y',
      idCard: idcard.value,
      role: 'admin',
      image: [],
      createdAt: formattedDate,
    );
    messages.insert(0, welcomeMessage01);
  }

  Future<void> sendMessageWithTimeoutCheck() async {
    // print(isChatRoom);
    if (lastStatusEnd.value == 'N') return;
    try {
// print('isOutOfWorkingHours.value: ${isOutOfWorkingHours.value}');

      // if (isOutOfWorkingHours.value) {
      var today = DateTime.now();
      var todayDate =
          DateTime(today.year, today.month, today.day); // เก็บวันที่ปัจจุบัน
      // ตรวจสอบว่าต้องส่งข้อความใหม่หรือไม่
      List messagesText = messages.map((e) => e.message).toList();

      if (lastSentDate.value == null ||
          lastSentDate.value != todayDate ||
          !messagesText.contains('หมดเวลาทำการแล้ว')) {
        var outTime = ChatMessage(
          sender: name.value,
          receiver: name.value,
          message:
              'ขณะนี้อยู่นอกเวลาทำการ กรุณาติดต่ออีกครั้งในเวลา (จันทร์-ศุกร์ 08.30-20.00 น. , เสาร์-อาทิตย์ 08.30-18.00 น.)',
          type: 'text',
          statusRead: 'RU',
          statusConnect: 'N',
          statusEnd: 'Y',
          idCard: idcard.value,
          role: 'admin',
          image: [],
        );
        _upsertMessage(outTime.copyWith(
          id: 'local:out-of-hours:${todayDate.toIso8601String()}',
          createdAt: DateTime.now().toUtc().toIso8601String(),
        ));
        lastSentDate.value = todayDate;
// print('Message sent and date updated to: $todayDate');
      }
    } catch (e) {
// print('Error in sendMessageWithTimeoutCheck: $e');
    }
  }

  void triggerTimeoutEvent() {
// print('Triggering Timeout event');
    if (isSocketConnected) socket.emit('Timeout');
  }

  void clearChat() {
    _historyAnchor = null;
    chat.value = ChatModel();
    messages.value = [];

    // Optionally, you can also call refresh to trigger UI updates
    messages.refresh();
    chat.refresh();
  }

  Future<void> getMessagePagination() async {
    if (idcard.value == null || _loadingHistory || _closed) return;
    _loadingHistory = true;

    // กำหนดหน้า page และ limit
    final request = chat.value;
    final page = request.page == null ? 1 : request.page! + 1;
    final limit = (request.limit ?? 10);

    final url =
        '${BaseService().domainChat}getPageMessages?page=$page&limit=$limit${_historyAnchor == null ? '' : '&anchor=${Uri.encodeQueryComponent(_historyAnchor!)}'}';

    try {
      final response = await client.getUri(url);

      if (response.statusCode == 200) {
        final json =
            jsonDecode(response.body); // Decode the JSON string into a Map
        _historyAnchor ??= json['historyAnchor'] as String?;
        final data = ChatModel.fromJson(
            json as Map<String, dynamic>); // Parse it into the ChatModel

        chat.value = data;

        // Ensure chat.value.messages is not null or empty
        if (chat.value.messages != null) {
// print(chat.value.messages);
          _mergeMessages(chat.value.messages ?? []);
          // Refresh to update the UI or listeners
          messages.refresh();
        }
      } else {
// print('Failed to load status end: ${response.statusCode}');
        return;
      }
    } catch (e) {
// print('Error checking status end: $e');
      return;
    } finally {
      _loadingHistory = false;
    }
  }

  void getStatusSendAdmin() async {
    if (idcard.value == null) return;

    final url = '${BaseService().domainChat}getStatusSendAdmin';

    try {
      final response = await client.getUri(url);

      if (response.statusCode == 200) {
        final json =
            jsonDecode(response.body); // Decode the JSON string into a Map
        final data = StatusSendAdminModel.fromJson(
            json as Map<String, dynamic>); // Parse it into the ChatModel

        statusSendAdmin.value = data;
        countSA.value = data.totalSA ?? 0;
        countSA.refresh();
      } else {
// print('Failed to load status end: ${response.statusCode}');
        return;
      }
    } catch (e) {
// print('Error checking status end: $e');
      return;
    }
  }
}
