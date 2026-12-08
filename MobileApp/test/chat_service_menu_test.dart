import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_chaseapp/screen/chat/chat_service_menu.dart';

void main() {
  testWidgets('shows three topics and emits the selected service',
      (tester) async {
    String? selected;
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: ChatServiceMenu(
      expanded: true,
      onToggle: () {},
      onSelect: (value) => selected = value,
      customerName: 'ทดสอบ',
    ))));
    expect(find.text('สวัสดีค่ะ คุณ ทดสอบ'), findsOneWidget);
    for (final topic in ['ชำระเงิน', 'ขอเอกสาร', 'ติดต่อเจ้าหน้าที่']) {
      expect(find.text(topic), findsOneWidget);
      await tester.tap(find.text(topic));
      expect(selected, topic);
    }
    expect(tester.takeException(), isNull);
  });

  testWidgets('collapsed menu reopens and unavailable services cannot send',
      (tester) async {
    var toggled = false;
    var sent = false;
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: ChatServiceMenu(
      expanded: false,
      onToggle: () => toggled = true,
      onSelect: (_) => sent = true,
    ))));
    expect(find.text('ชำระเงิน'), findsNothing);
    await tester.tap(find.text('เมนูบริการของน้อง C'));
    expect(toggled, isTrue);
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: ChatServiceMenu(
      expanded: true,
      enabled: false,
      onToggle: () {},
      onSelect: (_) => sent = true,
    ))));
    await tester.tap(find.text('ชำระเงิน'));
    expect(sent, isFalse);
  });
}
