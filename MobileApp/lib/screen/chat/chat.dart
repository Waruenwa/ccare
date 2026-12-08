import 'chat_service_menu.dart';
import 'dart:async';
import 'dart:io';
import 'package:grouped_list/grouped_list.dart';
// import 'package:image_gallery_saver/image_gallery_saver.dart';
import 'package:intl/intl.dart';
import 'package:mobile_chaseapp/screen/chat/formatdate_chat.dart';
import 'package:mobile_chaseapp/services/base_service.dart';
import 'package:mobile_chaseapp/utils/dowloadimage.dart';
import 'package:path/path.dart' as path;
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:get/get.dart';
import 'package:image_picker/image_picker.dart';
import 'package:mobile_chaseapp/getcontroller/getcontroller.dart';
import 'package:mobile_chaseapp/model/chat_model.dart';
import 'package:mobile_chaseapp/utils/my_constant.dart';
import 'package:mobile_chaseapp/utils/permission/permission_handler.dart';
import 'package:photo_view/photo_view.dart';
import 'package:url_launcher/url_launcher.dart';

class ChatScreen extends StatefulWidget {
  const ChatScreen({super.key});

  @override
  ChatScreenState createState() => ChatScreenState();
}

class ChatScreenState extends State<ChatScreen> {
  static const double _uploadMaxWidth = 1600;
  static const double _uploadMaxHeight = 1600;
  static const int _uploadImageQuality = 60;
  final ChatController chatController = Get.isRegistered<ChatController>()
      ? Get.find<ChatController>()
      : Get.put(ChatController());
  final BaseService _baseService = BaseService();
  final ImagePicker _picker = ImagePicker();
  final _controller = ScrollController();
  bool _isRefreshing = false;
  bool _isSending = false;
  bool _showHistory = false;
  late final AppLifecycleListener _listener;
  static const Set<String> _allowedUploadExtensions = {
    'jpg',
    'jpeg',
    'png',
    'pdf',
  };

  List filteredMessages = [];

  // Helper: สร้าง URL เต็มสำหรับรูปภาพ
  String _buildImageUrl(String url) {
    // ถ้าเป็นแค่ชื่อไฟล์ (ไม่มี http) ให้เติม base URL
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return _baseService.resolveChatImageUrl(url);
    }
    // ถ้าเป็น HTTPS อยู่แล้ว ใช้เลย
    return _baseService.resolveChatImageUrl(url);
  }

  @override
  void initState() {
    super.initState();
    chatController.setIsOnChat(true);
    _pullNewData();

    _listener = AppLifecycleListener(
      onShow: () => _handleTransition('show'),
      onResume: () => _handleTransition('resume'),
      onHide: () => _handleTransition('hide'),
      onInactive: () => _handleTransition('inactive'),
      onPause: () => _handleTransition('pause'),
      onDetach: () => _handleTransition('detach'),
      onRestart: () => _handleTransition('restart'),
      // This fires for each state change. Callbacks above fire only for
      // specific state transitions.
      onStateChange: _handleStateChange,
    );

    // Setup the listener.
    _controller.addListener(() {
      if (_controller.position.atEdge) {
        bool isTop = _controller.position.pixels == 0;
        if (isTop) {
          // print('At the top');
        } else {
          // print('aaa');
          _pullNewData();
        }
      }
    });
  }

  void _handleTransition(String name) async {
    if (name == "resume" || name == "show" || name == "restart") {
      // await chatControllerPut.handleSendWelcomeMessage();
      chatController.setMessageV2();
      // chatControllerPut.triggerTimeoutEvent();
      // chatControllerPut.isChatRoom = true;
      // chatControllerPut.isChatRoom = false;
      // chatControllerPut.updateStatusRead();
      setState(() {});
      _pullNewData();
    }
  }

  void _handleStateChange(AppLifecycleState state) {
    chatController.appLifecycleState.value = state;
  }

  void _pullNewData() async {
    if (_isRefreshing || !mounted) return;
    setState(() {
      _isRefreshing = true;
    });
    await chatController.getMessagePagination();
    if (!mounted) return;
    setState(() {
      _isRefreshing = false;
    });
  }

  @override
  void dispose() {
    _listener.dispose();
    chatController.setIsOnChat(false);
    _controller.dispose();
    super.dispose();
  }

  // ignore: unused_element
  Future<void> _pickImagesLegacy() async {
    final pickedFiles = await _picker.pickMultiImage();
    if (pickedFiles.isNotEmpty) {
      final List<File> imageFiles =
          pickedFiles.map((file) => File(file.path)).toList();

      // อัปโหลดภาพและรับ URL
      final imageUrls = await chatController.uploadImages(imageFiles);

      // ส่งข้อความพร้อมกับ URL ของภาพ
      var message = ChatMessage(
        sender: chatController.name.value,
        message: '',
        receiver: 'admin',
        type: 'file',
        statusRead: 'SU',
        role: 'user',
        statusConnect: 'N',
        idCard: chatController.idcard.value,
        image: imageUrls,
      );
      await chatController.sendMessage(message);
    }
  }

  Future<void> _pickImagesFromGallery() async {
    if (Platform.isAndroid) {
      await _openAndroidImagePicker();
      return;
    }

    if (Platform.isIOS) {
      await _openImagePicker();
      return;
    }

    final hasPermission = await PermissionHandler.hasPhotosPermission();
    if (hasPermission) {
      await _openImagePicker();
      return;
    }

    final granted = await PermissionHandler.requestPhotosPermission();
    if (granted) {
      await _openImagePicker();
      return;
    }

    if (!mounted) {
      return;
    }

    final shouldOpenSettings = await _showOpenSettingsDialog();
    if (shouldOpenSettings == true) {
      await PermissionHandler.openAppSettings();
    }
  }

  Future<void> _openImagePicker() async {
    try {
      final pickedFiles = await _picker.pickMultiImage(
        maxWidth: _uploadMaxWidth,
        maxHeight: _uploadMaxHeight,
        imageQuality: _uploadImageQuality,
        requestFullMetadata: false,
      );
      if (pickedFiles.isEmpty) {
        return;
      }

      final imageFiles = pickedFiles.map((file) => File(file.path)).toList();
      await _uploadSelectedFiles(imageFiles);
    } catch (error) {
      if (!mounted) {
        return;
      }

      if (Platform.isAndroid) {
        final errorMessage =
            error.toString().replaceFirst('Exception: ', '').trim();
        _showSnackBar(
          errorMessage.isEmpty
              ? 'ไม่สามารถเลือกรูปภาพได้ กรุณาลองใหม่อีกครั้ง'
              : errorMessage,
        );
        return;
      }

      final shouldOpenSettings = await _showOpenSettingsDialog();
      if (shouldOpenSettings == true) {
        await PermissionHandler.openAppSettings();
      }
    }
  }

  Future<void> _openAndroidImagePicker() async {
    try {
      final result = await FilePicker.platform.pickFiles(
        type: FileType.image,
        allowMultiple: true,
      );

      if (result == null || result.files.isEmpty) {
        return;
      }

      final imageFiles = result.files
          .where((file) => file.path != null && file.path!.isNotEmpty)
          .map((file) => File(file.path!))
          .toList();

      if (imageFiles.isEmpty) {
        _showSnackBar('ไม่พบไฟล์รูปภาพที่เลือก กรุณาลองใหม่อีกครั้ง');
        return;
      }

      await _uploadSelectedFiles(imageFiles);
    } catch (error) {
      if (!mounted) {
        return;
      }

      final errorMessage =
          error.toString().replaceFirst('Exception: ', '').trim();

      _showSnackBar(
        errorMessage.isEmpty
            ? 'ไม่สามารถเลือกรูปภาพได้ กรุณาลองใหม่อีกครั้ง'
            : errorMessage,
      );
    }
  }

  Future<bool?> _showOpenSettingsDialog() async {
    if (!mounted) {
      return false;
    }

    return showDialog<bool>(
      context: context,
      builder: (context) {
        return AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          title: const Text(
            'ยังไม่ได้รับสิทธิ์',
            textAlign: TextAlign.center,
          ),
          content: Text(
            Platform.isIOS
                ? 'กรุณากด "ไปที่ Settings" แล้วเปิดสิทธิ์ Photos ให้แอป'
                : 'กรุณาอนุญาตสิทธิ์เข้าถึงรูปภาพก่อนใช้งาน หรือกด "ไปที่ Settings" หากระบบไม่แสดงหน้าขอสิทธิ์อีก',
            textAlign: TextAlign.center,
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(context).pop(false),
              child: const Text('ยกเลิก'),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF103533),
                foregroundColor: Colors.white,
              ),
              onPressed: () => Navigator.of(context).pop(true),
              child: const Text('ไปที่ Settings'),
            ),
          ],
        );
      },
    );
  }

  Future<void> _uploadSelectedFiles(List<File> selectedFiles) async {
    if (_isSending || !mounted) return;
    if (selectedFiles.isEmpty) {
      _showSnackBar('ไม่พบไฟล์ที่เลือก กรุณาลองใหม่อีกครั้ง');
      return;
    }

    final unsupportedFiles = selectedFiles.where((file) {
      final fileExtension =
          path.extension(file.path).replaceFirst('.', '').toLowerCase();
      return !_allowedUploadExtensions.contains(fileExtension);
    }).toList();

    if (unsupportedFiles.isNotEmpty) {
      _showSnackBar('กรุณาเลือกไฟล์ .jpg, .jpeg, .png หรือ .pdf เท่านั้น');
      return;
    }

    setState(() => _isSending = true);
    try {
      final imageUrls = await chatController.uploadImages(selectedFiles);
      if (imageUrls.isEmpty) {
        throw Exception('ไม่พบข้อมูลไฟล์ที่อัปโหลด');
      }

      final message = ChatMessage(
        sender: chatController.name.value,
        message: '',
        receiver: 'admin',
        type: 'file',
        statusRead: 'SU',
        role: 'user',
        statusConnect: 'N',
        idCard: chatController.idcard.value,
        image: imageUrls,
      );
      await chatController.sendMessage(message);
    } catch (error) {
      if (!mounted) {
        return;
      }

      final errorMessage =
          error.toString().replaceFirst('Exception: ', '').trim();

      _showSnackBar(
        errorMessage.isEmpty
            ? 'ไม่สามารถอัปโหลดไฟล์ได้ กรุณาลองใหม่อีกครั้ง'
            : errorMessage,
      );
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  Future<void> _chooseAttachment() async {
    if (_isSending) return;
    final choice = await showModalBottomSheet<String>(
      context: context,
      builder: (context) => SafeArea(
          child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ListTile(
              leading: const Icon(Icons.photo),
              title: const Text('รูปภาพ'),
              onTap: () => Navigator.pop(context, 'image')),
          ListTile(
              leading: const Icon(Icons.picture_as_pdf),
              title: const Text('ไฟล์ PDF'),
              onTap: () => Navigator.pop(context, 'pdf')),
        ],
      )),
    );
    if (!mounted) return;
    if (choice == 'image') {
      await _pickImagesFromGallery();
    } else if (choice == 'pdf') {
      try {
        final result = await FilePicker.platform.pickFiles(
          type: FileType.custom,
          allowedExtensions: ['pdf'],
          allowMultiple: true,
        );
        if (!mounted || result == null) return;
        await _uploadSelectedFiles(result.files
            .where((file) => file.path != null)
            .map((file) => File(file.path!))
            .toList());
      } catch (error) {
        _showSnackBar(error.toString().replaceFirst('Exception: ', ''));
      }
    }
  }

  Future<void> _sendText() async {
    final draft = chatController.messageController.value.text;
    if (_isSending || draft.trim().isEmpty) return;
    setState(() => _isSending = true);
    try {
      await chatController.sendMessage(ChatMessage(
        sender: chatController.name.value,
        message: draft,
        receiver: 'admin',
        type: 'text',
        statusRead: 'SU',
        statusConnect: 'U',
        idCard: chatController.idcard.value,
        role: 'user',
        statusEnd: 'Y',
      ));
      if (chatController.messageController.value.text == draft) {
        chatController.messageController.value.clear();
      }
      if (mounted) setState(() => _showHistory = false);
    } catch (error) {
      _showSnackBar(error
          .toString()
          .replaceFirst('Exception: ', '')
          .replaceFirst('TimeoutException: ', ''));
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  Future<void> _selectService(String topic) async {
    if (_isSending) return;
    setState(() => _isSending = true);
    try {
      await chatController.selectService(topic);
      if (mounted) setState(() => _showHistory = false);
    } catch (error) {
      if (mounted)
        _showSnackBar(error.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _isSending = false);
    }
  }

  void _showSnackBar(String message) {
    if (!mounted) {
      return;
    }

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
      ),
    );
  }

  Future<bool> onWillPop() async {
    return false;
  }

  @override
  Widget build(BuildContext context) {
    return MediaQuery.withClampedTextScaling(
      minScaleFactor: 1,
      maxScaleFactor: 1,
      child: GestureDetector(
        onTap: () => FocusScope.of(context).unfocus(),
        child: PopScope(
          onPopInvoked: (didPop) async => await onWillPop().catchError(
            (error) {
              if (kDebugMode) {
                // print('error ===>> onWillPop: $error');
              }
              return false;
            },
          ),
          child: Stack(
            children: [
              Scaffold(
                appBar: AppBar(
                  title: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('น้อง C · ช่วยเหลือลูกค้า',
                            style: TextStyle(fontSize: 18)),
                        Obx(() => Text(
                            !chatController.sessionReady.value
                                ? 'กำลังเชื่อมต่อ…'
                                : chatController.conversationMode.value ==
                                        'DETAILS'
                                    ? 'รอคุณระบุเรื่องที่ต้องการให้ช่วย'
                                    : chatController.conversationMode.value ==
                                            'AI'
                                        ? 'ผู้ช่วย AI'
                                        : chatController.assignedName.value ==
                                                null
                                            ? 'รอเจ้าหน้าที่รับเรื่อง'
                                            : 'คุณ${chatController.assignedName.value} กำลังดูแล',
                            style: const TextStyle(
                                fontSize: 12, color: Colors.white70))),
                      ]),
                  actions: [
                    Obx(() => PopupMenuButton<String>(
                          tooltip: 'เมนูบริการ',
                          enabled: !_showHistory &&
                              !_isSending &&
                              chatController.sessionReady.value &&
                              chatController.conversationMode.value == 'AI',
                          icon: const Icon(Icons.more_horiz),
                          onSelected: _selectService,
                          itemBuilder: (_) => [
                            for (final topic in [
                              'สอบถามยอดชำระ',
                              'วิธีชำระเงิน / ขอ QR',
                              'ขอเอกสาร',
                              'ติดต่อเจ้าหน้าที่'
                            ])
                              PopupMenuItem(value: topic, child: Text(topic))
                          ],
                        )),
                    IconButton(
                      tooltip: _showHistory
                          ? 'กลับสู่เรื่องปัจจุบัน'
                          : 'ประวัติการสนทนา',
                      icon: Icon(_showHistory
                          ? Icons.chat_bubble_outline
                          : Icons.history),
                      onPressed: () =>
                          setState(() => _showHistory = !_showHistory),
                    )
                  ],
                  foregroundColor: Colors.white,
                  backgroundColor: const Color(0xFF103533),
                  leading: IconButton(
                    icon: const Icon(Icons.arrow_back),
                    onPressed: () {
                      Get.back(
                          result: true); // ส่งค่า true กลับไปยังหน้า Profile
                    },
                  ),
                ),
                body: Container(
                  color: const Color(0xFFF5F7F6),
                  child: Column(
                    children: [
                      Obx(() => chatController.sessionError.value == null
                          ? const SizedBox.shrink()
                          : Container(
                              width: double.infinity,
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 16, vertical: 10),
                              color: const Color(0xFFE8F3ED),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                      chatController.sessionError.value ??
                                          (!chatController.sessionReady.value
                                              ? 'กำลังโหลดการสนทนา…'
                                              : chatController.conversationMode
                                                          .value ==
                                                      'AI'
                                                  ? 'กำลังคุยกับน้อง C · ผู้ช่วย AI'
                                                  : chatController.assignedName
                                                              .value ==
                                                          null
                                                      ? 'ส่งเรื่องแล้ว · กำลังรอเจ้าหน้าที่รับงาน'
                                                      : 'เจ้าหน้าที่ ${chatController.assignedName.value} กำลังดูแล'),
                                      style: const TextStyle(
                                          color: Color(0xFF103533),
                                          fontSize: 13)),
                                  if (chatController.sessionError.value != null)
                                    TextButton.icon(
                                      onPressed: () =>
                                          chatController.startBotSession(),
                                      icon: const Icon(Icons.refresh, size: 18),
                                      label: const Text(
                                          'ลองเชื่อมต่อผู้ช่วยอีกครั้ง'),
                                    ),
                                ],
                              ),
                            )),
                      Obx(() => chatController.connectionStatus.value ==
                              'เชื่อมต่อแชทแล้ว'
                          ? const SizedBox.shrink()
                          : ListTile(
                              dense: true,
                              title: Text(chatController.connectionStatus.value,
                                  style: const TextStyle(fontSize: 13)),
                              trailing: IconButton(
                                tooltip: 'เชื่อมต่อแชทใหม่',
                                icon: const Icon(Icons.refresh),
                                onPressed: () => chatController.connectSocket(),
                              ),
                            )),
                      Expanded(
                        child: Obx(
                          () {
                            filteredMessages = chatController.messages
                                .where((row) =>
                                    _showHistory ||
                                    (row.conversationId ==
                                            chatController
                                                .activeConversationId.value &&
                                        row.conversationId != null &&
                                        !(row.clientMessageId ?? '')
                                            .startsWith('welcome:')))
                                .toList();

                            if (!_showHistory &&
                                !chatController.sessionReady.value &&
                                chatController.sessionError.value == null &&
                                filteredMessages.isEmpty) {
                              return const Center(
                                  child: CircularProgressIndicator());
                            }

                            if (!_showHistory &&
                                filteredMessages.isEmpty &&
                                chatController.sessionReady.value &&
                                chatController.conversationMode.value == 'AI') {
                              return ListView(children: [
                                ChatWelcomeCard(
                                  customerName: chatController.name.value ?? '',
                                  enabled: !_isSending &&
                                      chatController.isSocketConnected,
                                  onSelect: _selectService,
                                )
                              ]);
                            }
                            if (_showHistory && filteredMessages.isEmpty) {
                              return const Center(
                                  child: Text('ยังไม่มีประวัติการสนทนา'));
                            }

                            return GroupedListView<dynamic, String>(
                              // shrinkWrap: true,
                              controller: _controller,
                              reverse: true,
                              floatingHeader: true,
                              order: GroupedListOrder.DESC,
                              itemComparator: (element1, element2) {
                                DateTime dateTimeA =
                                    DateTime.parse(element1.createdAt);
                                DateTime dateTimeB =
                                    DateTime.parse(element2.createdAt);

                                return dateTimeA.compareTo(dateTimeB);
                              },
                              elements: filteredMessages,
                              groupBy: (element) {
                                return element.createdAt
                                    .toString()
                                    .substring(0, 10);
                              },
                              padding: const EdgeInsets.only(top: 16),
                              itemBuilder: (context, element) {
                                int index = filteredMessages.indexOf(element);
                                return chatList(element, index);
                              },
                              groupHeaderBuilder: (element) {
                                if (element.createdAt != null) {
                                  DateTime dateTime =
                                      DateTime.parse(element.createdAt);
                                  String dateFormat =
                                      DateFormat("yyyy-MM-dd").format(dateTime);
                                  String formattedDate =
                                      ChatDateFormatter.formatDate(dateFormat);
                                  return Center(
                                    child: Container(
                                      margin: EdgeInsets.symmetric(
                                        vertical: 14.h,
                                      ),
                                      child: Text(
                                        formattedDate,
                                        style: TextStyle(
                                          fontSize:
                                              MyConstant.setMediaQueryWidth(
                                            context,
                                            22,
                                          ),
                                          fontWeight: FontWeight.bold,
                                          color: const Color(0xFF103533),
                                        ),
                                      ),
                                    ),
                                  );
                                } else {
                                  return Center(
                                    child: Container(
                                      margin: EdgeInsets.symmetric(
                                        vertical: 14.h,
                                      ),
                                      child: Text(
                                        "Unknown Date",
                                        style: TextStyle(
                                          fontSize:
                                              MyConstant.setMediaQueryWidth(
                                            context,
                                            22,
                                          ),
                                          fontWeight: FontWeight.bold,
                                          color: const Color(0xFF103533),
                                        ),
                                      ),
                                    ),
                                  );
                                }
                              },
                              groupSeparatorBuilder: (String groupValue) {
                                if (groupValue.isNotEmpty) {
                                  String formattedDate =
                                      ChatDateFormatter.formatDate(groupValue);
                                  return Center(
                                    child: Text(formattedDate),
                                  );
                                } else {
                                  return const Center(
                                    child: SizedBox.shrink(),
                                  );
                                }
                              },
                            );
                          },
                        ),
                      ),
                      if (_showHistory)
                        Padding(
                            padding: const EdgeInsets.all(12),
                            child: FilledButton.icon(
                              onPressed: () =>
                                  setState(() => _showHistory = false),
                              icon: const Icon(Icons.chat_bubble_outline),
                              label: const Text('กลับไปสนทนาปัจจุบัน'),
                            ))
                      else ...[
                        Obx(() => chatController.sessionReady.value &&
                                chatController.conversationMode.value == 'AI'
                            ? ChatQuickActions(
                                onSelect: _selectService,
                                enabled: !_isSending &&
                                    chatController.sessionReady.value &&
                                    chatController.connectionStatus.value ==
                                        'เชื่อมต่อแชทแล้ว',
                              )
                            : const SizedBox.shrink()),
                        Obx(() => chatController.sessionReady.value &&
                                chatController.conversationMode.value != 'AI'
                            ? ChatHandoffStatus(
                                waitingForDetails:
                                    chatController.conversationMode.value ==
                                        'DETAILS',
                                assignedName: chatController.assignedName.value,
                              )
                            : const SizedBox.shrink()),
                        Obx(() => chatController.botReplying.value
                            ? const Padding(
                                padding: EdgeInsets.symmetric(
                                    horizontal: 16, vertical: 4),
                                child: Align(
                                    alignment: Alignment.centerLeft,
                                    child: Text('น้อง C กำลังตอบ…',
                                        style: TextStyle(
                                            fontSize: 12, color: Colors.grey))))
                            : const SizedBox.shrink()),
                        //ในส่วนแป้นพิม ส่งข้่อความ
                        Padding(
                          padding: const EdgeInsets.only(
                            top: 4,
                            left: 10,
                            right: 10,
                            bottom: 12,
                          ),
                          child: Container(
                            decoration: BoxDecoration(
                              color: Colors.grey.shade200,
                              borderRadius: BorderRadius.circular(24),
                            ),
                            child: Row(
                              children: [
                                IconButton(
                                  icon: const Icon(
                                    Icons.attach_file,
                                    size: 25,
                                    color: Color.fromARGB(255, 29, 105, 101),
                                  ),
                                  onPressed:
                                      _isSending ? null : _chooseAttachment,
                                ),
                                Expanded(
                                  child: Container(
                                    constraints:
                                        const BoxConstraints(maxHeight: 150),
                                    child: TextFormField(
                                      maxLines: null,
                                      keyboardType: TextInputType.multiline,
                                      controller: chatController
                                          .messageController.value,
                                      decoration: const InputDecoration(
                                        hintText:
                                            'พิมพ์ข้อความหรือเรื่องที่ต้องการให้ช่วย…',
                                        border: OutlineInputBorder(
                                            borderSide: BorderSide.none),
                                      ),
                                      style: const TextStyle(fontSize: 16),
                                    ),
                                  ),
                                ),
                                IconButton(
                                  icon: _isSending
                                      ? const SizedBox(
                                          width: 20,
                                          height: 20,
                                          child: CircularProgressIndicator(
                                              strokeWidth: 2),
                                        )
                                      : const Icon(
                                          Icons.send,
                                          color:
                                              Color.fromARGB(255, 29, 105, 101),
                                        ),
                                  onPressed: _isSending ? null : _sendText,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              if (_isRefreshing) ...[
                // ui reload
                Transform.translate(
                  offset: const Offset(
                    0,
                    100,
                  ),
                  child: Opacity(
                    opacity: (100 / 100.0).clamp(0.0, 1.0),
                    child: Align(
                      alignment: Alignment.topCenter,
                      child: Container(
                        padding: const EdgeInsets.all(8),
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                            color: const Color(0xFFECECEC),
                            borderRadius: BorderRadius.circular(150 / 2)),
                        child: CircularProgressIndicator(
                          color: Colors.teal.shade500,
                        ),
                      ),
                    ),
                  ),
                )
              ]
            ],
          ),
        ),
      ),
    );
  }

  Widget chatList(ChatMessage message, int index) {
    return Column(
      crossAxisAlignment: message.role == 'user' &&
              message.idCard == chatController.idcard.value
          ? CrossAxisAlignment.end
          : CrossAxisAlignment.start,
      children: [
        const SizedBox(
          height: 10,
        ),
        if (message.role != 'user')
          Container(
            margin: EdgeInsets.symmetric(
              horizontal: 12.w,
            ),
            child: CircleAvatar(
              backgroundColor: Colors.grey.shade200,
              radius: 22,
              child: Image.asset(
                'assets/image/icon_a.png',
                fit: BoxFit.cover,
                height: 18.h,
              ),
            ),
          ),
        message.type == 'text'
            ? Column(
                children: [
                  Column(
                    crossAxisAlignment: message.role == 'user' &&
                            message.idCard == chatController.idcard.value
                        ? CrossAxisAlignment.end
                        : CrossAxisAlignment.start,
                    children: [
                      Container(
                        margin: EdgeInsets.only(
                          top: 10,
                          // bottom: index == filteredMessages.length - 1 ? 30 : 5,
                          left: message.role == 'user' ? 80 : 15,
                          right: message.role == 'user' ? 15 : 80,
                          bottom: 5,
                        ),
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: message.role == 'user'
                              ? const Color(0xFF0084FF)
                              : Colors.grey[200],
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Column(
                          children: [
                            Text(
                              message.message ?? '',
                              style: TextStyle(
                                fontSize: MyConstant.setMediaQueryWidth(
                                  context,
                                  20,
                                ),
                                color: message.role == 'user'
                                    ? Colors.white
                                    : Colors.black,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Container(
                        margin: EdgeInsets.symmetric(
                          horizontal: 20.w,
                        ),
                        child: Row(
                          mainAxisAlignment: message.role == 'user' &&
                                  message.idCard == chatController.idcard.value
                              ? MainAxisAlignment.end
                              : MainAxisAlignment.start,
                          children: [
                            if (message.statusRead == 'RU' ||
                                message.statusRead == 'RA')
                              const Text('อ่านแล้ว')
                            else if (message.statusRead == 'SU' ||
                                message.statusRead == 'SA')
                              const SizedBox.shrink(),
                            const SizedBox(
                              width: 5,
                            ),
                            Text(
                              message.createdAt != null
                                  ? DateFormat('HH:mm').format(
                                      DateTime.parse(message.createdAt!).add(
                                        const Duration(hours: 7),
                                      ),
                                    )
                                  : 'Invalid Date',
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ],
              )
            : message.image != null && message.image!.isNotEmpty
                ? Container(
                    margin: EdgeInsets.only(
                      top: 10,
                      bottom: 10,
                      left: message.role == 'user' ? 80 : 15,
                      right: message.role == 'user' ? 15 : 80,
                    ),
                    child: Wrap(
                      spacing: 8.0,
                      runSpacing: 8.0,
                      alignment: WrapAlignment.center,
                      children: [
                        ...message.image!.map((fileUrl) {
                          final resolvedFileUrl = _buildImageUrl(fileUrl);
                          final resolvedFileUri = Uri.tryParse(resolvedFileUrl);
                          String fileName = path.basename(
                            resolvedFileUri?.path ?? resolvedFileUrl,
                          );
                          final imageExtension =
                              fileName.split('.').last.toLowerCase();
                          bool isImage = [
                            'jpg',
                            'jpeg',
                            'png',
                            'gif',
                            'webp',
                          ].contains(imageExtension);
                          if (isImage) {
                            return InkWell(
                              onTap: () async {
                                if (mounted) {
                                  await showDialog(
                                    context: context,
                                    builder: (context) {
                                      return Stack(
                                        children: [
                                          Positioned.fill(
                                            child: PhotoView(
                                              imageProvider: NetworkImage(
                                                resolvedFileUrl,
                                              ),
                                            ),
                                          ),
                                          Positioned(
                                            top: 20,
                                            right: 10,
                                            child: Row(
                                              children: [
                                                Container(
                                                  decoration: BoxDecoration(
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                      10,
                                                    ),
                                                    color: Colors.grey.shade300
                                                        .withOpacity(.2),
                                                  ),
                                                  child: IconButton(
                                                    icon: const Icon(
                                                      Icons.download,
                                                      color: Colors.white,
                                                      size: 30,
                                                    ),
                                                    onPressed: () async {
                                                      await dowloadImage(
                                                        resolvedFileUrl,
                                                      );
                                                      // Get.dialog(widget)
                                                      showDialog(
                                                        // ignore: use_build_context_synchronously
                                                        context: context,
                                                        builder: (context) {
                                                          return AlertDialog(
                                                            content: SizedBox(
                                                              height: MyConstant
                                                                  .setMediaQueryWidth(
                                                                      context,
                                                                      340),
                                                              child: Column(
                                                                mainAxisAlignment:
                                                                    MainAxisAlignment
                                                                        .center,
                                                                children: [
                                                                  Image.asset(
                                                                    'assets/image/success.png',
                                                                    height:
                                                                        50.h,
                                                                    fit: BoxFit
                                                                        .cover,
                                                                  ),
                                                                  SizedBox(
                                                                    height:
                                                                        20.h,
                                                                  ),
                                                                  Text(
                                                                    "สำเร็จ",
                                                                    style:
                                                                        TextStyle(
                                                                      fontSize:
                                                                          30.sp,
                                                                      color: const Color(
                                                                          0xFF103533),
                                                                      fontWeight:
                                                                          FontWeight
                                                                              .bold,
                                                                    ),
                                                                  ),
                                                                  SizedBox(
                                                                    height:
                                                                        10.h,
                                                                  ),
                                                                  Text(
                                                                    "บันทึกรูปภาพสำเร็จ",
                                                                    style:
                                                                        TextStyle(
                                                                      fontSize:
                                                                          19.sp,
                                                                      color: Colors
                                                                          .grey
                                                                          .shade500,
                                                                      fontWeight:
                                                                          FontWeight
                                                                              .normal,
                                                                    ),
                                                                  ),
                                                                  SizedBox(
                                                                    height:
                                                                        20.h,
                                                                  ),
                                                                  Center(
                                                                    child:
                                                                        TextButton(
                                                                      onPressed:
                                                                          () {
                                                                        Navigator.of(context)
                                                                            .pop();
                                                                      },
                                                                      child:
                                                                          Container(
                                                                        decoration:
                                                                            BoxDecoration(
                                                                          color:
                                                                              const Color(0xFF103533),
                                                                          borderRadius:
                                                                              BorderRadius.circular(5),
                                                                        ),
                                                                        child:
                                                                            Padding(
                                                                          padding: const EdgeInsets
                                                                              .all(
                                                                              8),
                                                                          child:
                                                                              Icon(
                                                                            Icons.close,
                                                                            size:
                                                                                20.h,
                                                                            color:
                                                                                Colors.white,
                                                                          ),
                                                                        ),
                                                                      ),
                                                                    ),
                                                                  ),
                                                                ],
                                                              ),
                                                            ),
                                                          );
                                                        },
                                                      );
                                                    },
                                                  ),
                                                ),
                                                const SizedBox(
                                                  width: 10,
                                                ),
                                                IconButton(
                                                  icon: const Icon(
                                                    Icons.close,
                                                    color: Colors.white,
                                                    size: 40,
                                                  ),
                                                  onPressed: () {
                                                    Navigator.of(context).pop();
                                                  },
                                                ),
                                              ],
                                            ),
                                          ),
                                        ],
                                      );
                                    },
                                  );
                                }
                              },
                              child: Column(
                                crossAxisAlignment: message.role == 'user' &&
                                        message.idCard ==
                                            chatController.idcard.value
                                    ? CrossAxisAlignment.end
                                    : CrossAxisAlignment.start,
                                children: [
                                  Container(
                                    width: MyConstant.setMediaQueryWidth(
                                        context, 150),
                                    height: MyConstant.setMediaQueryHeight(
                                        context, 120),
                                    clipBehavior: Clip.hardEdge,
                                    decoration: BoxDecoration(
                                      border: Border.all(
                                          color: Colors.grey.shade300,
                                          width: 1.0),
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Image.network(
                                      resolvedFileUrl,
                                      fit: BoxFit.cover,
                                      errorBuilder:
                                          (context, error, stackTrace) =>
                                              const Icon(Icons.error,
                                                  color: Colors.red),
                                    ),
                                  ),
                                  Align(
                                    alignment: message.role == 'user' &&
                                            message.idCard ==
                                                chatController.idcard.value
                                        ? Alignment.centerRight
                                        : Alignment.centerLeft,
                                    child: Container(
                                      margin: EdgeInsets.symmetric(
                                        horizontal: 8.w,
                                      ),
                                      child: Row(
                                        mainAxisAlignment: message.role ==
                                                    'user' &&
                                                message.idCard ==
                                                    chatController.idcard.value
                                            ? MainAxisAlignment.end
                                            : MainAxisAlignment.start,
                                        children: [
                                          if (message.statusRead == 'RU' ||
                                              message.statusRead == 'RA')
                                            const Text('อ่านแล้ว')
                                          else if (message.statusRead == 'SU' ||
                                              message.statusRead == 'SA')
                                            const SizedBox.shrink(),
                                          const SizedBox(
                                            width: 5,
                                          ),
                                          Text(
                                            message.createdAt != null
                                                ? DateFormat('HH:mm').format(
                                                    DateTime.parse(
                                                            message.createdAt!)
                                                        .add(
                                                      const Duration(hours: 7),
                                                    ),
                                                  )
                                                : 'Invalid Date',
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            );
                          }
                          return InkWell(
                            onTap: () async {
                              if (await canLaunch(resolvedFileUrl)) {
                                await launch(resolvedFileUrl);
                              } else {
                                throw 'Could not launch $resolvedFileUrl';
                              }
                            },
                            child: Column(
                              crossAxisAlignment: message.role == 'user' &&
                                      message.idCard ==
                                          chatController.idcard.value
                                  ? CrossAxisAlignment.end
                                  : CrossAxisAlignment.start,
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(8),
                                  decoration: BoxDecoration(
                                    border: Border.all(
                                        color: Colors.grey.shade300,
                                        width: 1.0),
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      const Icon(Icons.picture_as_pdf,
                                          color: Colors.red),
                                      const SizedBox(width: 8),
                                      Text(fileName),
                                    ],
                                  ),
                                ),
                                Align(
                                  alignment: message.role == 'user' &&
                                          message.idCard ==
                                              chatController.idcard.value
                                      ? Alignment.centerRight
                                      : Alignment.centerLeft,
                                  child: Container(
                                    margin: EdgeInsets.symmetric(
                                      horizontal: 8.w,
                                    ),
                                    child: Row(
                                      mainAxisAlignment: message.role ==
                                                  'user' &&
                                              message.idCard ==
                                                  chatController.idcard.value
                                          ? MainAxisAlignment.end
                                          : MainAxisAlignment.start,
                                      children: [
                                        if (message.statusRead == 'RU' ||
                                            message.statusRead == 'RA')
                                          const Text('อ่านแล้ว')
                                        else if (message.statusRead == 'SU' ||
                                            message.statusRead == 'SA')
                                          const SizedBox.shrink(),
                                        const SizedBox(
                                          width: 5,
                                        ),
                                        Text(
                                          message.createdAt != null
                                              ? DateFormat('HH:mm').format(
                                                  DateTime.parse(
                                                          message.createdAt!)
                                                      .add(
                                                    const Duration(hours: 7),
                                                  ),
                                                )
                                              : 'Invalid Date',
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          );
                        }).toList()
                      ],
                    ),
                  )
                : const SizedBox.shrink(),
      ],
    );
  }
}
