import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:mobile_chaseapp/getcontroller/getcontroller.dart';
import 'package:mobile_chaseapp/model/chat_model.dart';
import 'package:mobile_chaseapp/screen/chat/chat.dart';

// Transport double: backend state transitions are covered by arma-bot.test.js.
class PreviewChatController extends ChatController {
  PreviewChatController() {
    sessionReady.value = true;
    connectionStatus.value = 'เชื่อมต่อแชทแล้ว';
    activeConversationId.value = 'current';
    name.value = 'ทดสอบ';
    idcard.value = '9999999999999';
  }
  @override
  bool get isSocketConnected => true;
  @override
  // The UI double must not start the real controller's network connections.
  // ignore: must_call_super
  void onInit() {}
  @override
  void setIsOnChat(bool value) {}
  @override
  Future<void> getMessagePagination() async {}
  @override
  void userOffline() {}
  @override
  Future<void> selectService(String text) async {
    messages.add(ChatMessage(
        id: 'request',
        conversationId: 'current',
        role: 'user',
        idCard: idcard.value,
        type: 'text',
        message: text,
        createdAt: '2026-12-02T06:00:00Z'));
    conversationMode.value = 'DETAILS';
  }

  @override
  Future<void> sendMessage(ChatMessage message) async {
    messages.add(ChatMessage(
        id: 'reason',
        conversationId: 'current',
        role: 'user',
        idCard: idcard.value,
        type: 'text',
        message: message.message,
        createdAt: '2026-12-02T06:00:01Z'));
    conversationMode.value = 'HUMAN';
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    final loader = FontLoader('FC Iconic')
      ..addFont(rootBundle.load('assets/fonts/FC Iconic Regular.ttf'));
    await loader.load();
    await (FontLoader('MaterialIcons')
          ..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf')))
        .load();
  });

  testWidgets(
      'welcome, reason entry, queue and staff acceptance render in the same room',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    Get.testMode = true;
    final controller = Get.put<ChatController>(PreviewChatController());
    controller.messages.add(ChatMessage(
        id: 'old',
        conversationId: 'old-case',
        role: 'user',
        type: 'text',
        message: 'ประวัติเดิม',
        createdAt: '2026-12-01T06:00:00Z'));
    final boundaryKey = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
        key: boundaryKey,
        child: ScreenUtilInit(
            designSize: const Size(390, 844),
            builder: (_, __) => GetMaterialApp(
                debugShowCheckedModeBanner: false,
                theme: ThemeData(fontFamily: 'FC Iconic'),
                home: const ChatScreen()))));
    await tester.pumpAndSettle();

    Future<void> preview(String name) async {
      final boundary = boundaryKey.currentContext!.findRenderObject()!
          as RenderRepaintBoundary;
      await tester.runAsync(() async {
        final image = await boundary.toImage(pixelRatio: 2);
        final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
        final directory = Directory('build/chat-previews')
          ..createSync(recursive: true);
        await File('${directory.path}/$name.png')
            .writeAsBytes(bytes!.buffer.asUint8List());
        image.dispose();
      });
    }

    expect(find.text('วันนี้ให้น้อง C ช่วยเรื่องอะไรคะ?'), findsOneWidget);
    expect(find.text('ประวัติเดิม'), findsNothing);
    expect(find.text('Chat: http://10.0.2.2:5700/'), findsNothing);
    await preview('welcome');
    await tester.tap(find.byTooltip('ประวัติการสนทนา'));
    await tester.pumpAndSettle();
    expect(find.text('ประวัติเดิม'), findsOneWidget);
    await tester.tap(find.byTooltip('กลับสู่เรื่องปัจจุบัน'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('ติดต่อเจ้าหน้าที่').first);
    await tester.pumpAndSettle();
    expect(find.text('ระบุเรื่องก่อนเข้าคิว'), findsOneWidget);
    expect(find.text('กำลังรอเจ้าหน้าที่รับเรื่อง'), findsNothing);
    await preview('reason');
    await tester.enterText(find.byType(TextFormField), 'ต้องการตรวจสอบยอดชำระ');
    await tester.tap(find.byIcon(Icons.send));
    await tester.pumpAndSettle();
    expect(find.text('กำลังรอเจ้าหน้าที่รับเรื่อง'), findsOneWidget);
    expect(find.text('ต้องการตรวจสอบยอดชำระ'), findsOneWidget);
    expect(controller.messageController.value.text, isEmpty);
    await preview('waiting');
    controller.assignedName.value = 'เมย์';
    await tester.pumpAndSettle();
    expect(find.text('คุณเมย์ พร้อมให้บริการ'), findsOneWidget);
    await preview('assigned');
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    Get.reset();
  });
}
