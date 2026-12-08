import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_chaseapp/component/rating_widget.dart';

void main() {
  testWidgets('low ratings require a reason before enabling save',
      (tester) async {
    await tester.pumpWidget(const MaterialApp(
      home: Scaffold(body: RatingDialogWidget()),
    ));
    final save = find.widgetWithText(ElevatedButton, 'บันทึกคะแนน');
    expect(tester.widget<ElevatedButton>(save).onPressed, isNull);
    expect(find.text('แตะเลือกความพึงพอใจของคุณ'), findsOneWidget);
    for (final label in ['ไม่พอใจ', 'เฉย ๆ', 'พอใจ']) {
      expect(find.text(label), findsOneWidget);
    }
    await tester.tap(find.byKey(const ValueKey('rating-3')));
    await tester.pumpAndSettle();
    expect(tester.widget<ElevatedButton>(save).onPressed, isNotNull);

    for (final rating in [1, 2]) {
      final option = find.byKey(ValueKey('rating-$rating'));
      await tester.ensureVisible(option);
      await tester.tap(option);
      await tester.pumpAndSettle();
      expect(tester.widget<ElevatedButton>(save).onPressed, isNull);
      await tester.tap(find.text('เลือกเหตุผล'));
      await tester.pumpAndSettle();
      final reason =
          find.widgetWithText(ListTile, 'ยอดหนี้ไม่ตรง หรือชำระแล้วยอดไม่ลด');
      await tester.ensureVisible(reason);
      await tester.tap(reason);
      await tester.pumpAndSettle();
      expect(tester.widget<ElevatedButton>(save).onPressed, isNotNull);
    }
  });

  for (final size in [
    const Size(320, 568),
    const Size(360, 640),
    const Size(844, 390),
    const Size(1024, 768),
  ]) {
    for (final keyboard in [0.0, 180.0]) {
      for (final reason in ['อื่นๆ', 'อยากเห็นรายละเอียดมากขึ้น (โปรดระบุ)']) {
        testWidgets(
            'rating remains usable at $size with keyboard $keyboard for $reason',
            (tester) async {
          tester.view.physicalSize = size;
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);
          await tester.pumpWidget(MaterialApp(
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(context).copyWith(
                padding: const EdgeInsets.only(top: 24, bottom: 16),
                viewInsets: EdgeInsets.only(bottom: keyboard),
                textScaler: const TextScaler.linear(1.5),
              ),
              child: child!,
            ),
            home: const Scaffold(body: RatingDialogWidget()),
          ));
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);

          final firstRating = find.byKey(const ValueKey('rating-1'));
          await Scrollable.ensureVisible(
            tester.element(firstRating),
            alignment: 0.5,
          );
          await tester.tap(firstRating);
          await tester.pumpAndSettle();
          await tester.ensureVisible(find.text('เลือกเหตุผล'));
          await tester.tap(find.text('เลือกเหตุผล'));
          await tester.pumpAndSettle();
          final other = find.widgetWithText(ListTile, reason);
          await Scrollable.ensureVisible(
            tester.element(other),
            alignment: 0.5,
          );
          await tester.tap(other);
          await tester.pumpAndSettle();
          // Selecting a reason keeps the list open and the form on screen.
          expect(find.byType(ListTile), findsNWidgets(5));
          final comment = find.byType(TextFormField);
          final save = find.widgetWithText(ElevatedButton, 'บันทึกคะแนน');
          final inputRect = tester.getRect(find.byType(EditableText));
          // The input scrolls into view without an explicit test scroll.
          expect(inputRect.top, lessThan(tester.getRect(save).top));
          expect(inputRect.bottom,
              greaterThan(tester.getRect(find.byType(Dialog)).top));
          expect(tester.widget<ElevatedButton>(save).onPressed, isNull);
          await tester.enterText(comment, '   ');
          await tester.pumpAndSettle();
          expect(tester.widget<ElevatedButton>(save).onPressed, isNull);
          await tester.enterText(comment, 'บริการ ดี Test123😊!');
          await tester.pumpAndSettle();
          expect(find.text('บริการ ดี Test'), findsOneWidget);
          expect(tester.takeException(), isNull);

          expect(tester.widget<ElevatedButton>(save).onPressed, isNotNull);
          final buttonRect = tester.getRect(save);
          expect(buttonRect.top, greaterThanOrEqualTo(24));
          expect(buttonRect.bottom, lessThanOrEqualTo(size.height - keyboard));
          expect(buttonRect.left, greaterThanOrEqualTo(0));
          expect(buttonRect.right, lessThanOrEqualTo(size.width));
          // Clearing the comment disables saving again without an API call.
          await tester.enterText(comment, '');
          await tester.pumpAndSettle();
          expect(tester.widget<ElevatedButton>(save).onPressed, isNull);
          expect(tester.takeException(), isNull);
        });
      }
    }
  }
  for (final size in [
    const Size(320, 568),
    const Size(402, 874),
    const Size(844, 390),
  ]) {
    testWidgets('production modal follows keyboard changes at $size',
        (tester) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      tester.view.padding = const FakeViewPadding(top: 24, bottom: 16);
      tester.view.viewPadding = const FakeViewPadding(top: 24, bottom: 16);
      addTearDown(tester.view.reset);
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: Builder(
              builder: (context) => TextButton(
                    onPressed: () => showServiceRatingDialog(context),
                    child: const Text('open rating'),
                  )),
        ),
      ));
      await tester.tap(find.text('open rating'));
      await tester.pumpAndSettle();
      final firstRating = find.byKey(const ValueKey('rating-1'));
      await Scrollable.ensureVisible(
        tester.element(firstRating),
        alignment: 0.5,
      );
      await tester.tap(firstRating);
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('เลือกเหตุผล'));
      await tester.tap(find.text('เลือกเหตุผล'));
      await tester.pumpAndSettle();
      final reason =
          find.widgetWithText(ListTile, 'อยากเห็นรายละเอียดมากขึ้น (โปรดระบุ)');
      await Scrollable.ensureVisible(tester.element(reason), alignment: 0.5);
      await tester.tap(reason);
      await tester.pumpAndSettle();
      final input = find.byType(EditableText);
      final comment = find.byType(TextFormField);
      final save = find.widgetWithText(ElevatedButton, 'บันทึกคะแนน');
      final nextReason =
          find.widgetWithText(ListTile, 'แอปช้า ค้าง หรือเข้าใช้งานยาก');
      expect(tester.getRect(comment).bottom,
          lessThanOrEqualTo(tester.getRect(nextReason).top));
      await tester.tap(input);
      await tester.pumpAndSettle();
      expect(tester.widget<EditableText>(input).focusNode.hasFocus, isTrue);
      final keyboardHeight = size.height < 500 ? 180.0 : 300.0;
      for (final height in [80.0, keyboardHeight]) {
        tester.view.viewInsets = FakeViewPadding(bottom: height);
        await tester.pumpAndSettle();
        final viewport = tester.getRect(find.byType(SingleChildScrollView));
        final inputCenter = tester.getCenter(input);
        expect(viewport.contains(inputCenter), isTrue);
        expect(tester.getRect(save).bottom,
            lessThanOrEqualTo(size.height - height));
        expect(tester.takeException(), isNull);
      }
      expect(tester.widget<TextFormField>(comment).controller!.text, isEmpty);
      expect(tester.widget<ElevatedButton>(save).onPressed, isNull);
      await tester.enterText(comment, 'อยากเห็นรายละเอียดการชำระเงิน');
      await tester.pumpAndSettle();
      expect(tester.widget<ElevatedButton>(save).onPressed, isNotNull);
      await tester.testTextInput.receiveAction(TextInputAction.done);
      tester.view.viewInsets = const FakeViewPadding();
      await tester.pumpAndSettle();
      expect(tester.widget<EditableText>(input).focusNode.hasFocus, isFalse);
      expect(find.text('อยากเห็นรายละเอียดการชำระเงิน'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
}
