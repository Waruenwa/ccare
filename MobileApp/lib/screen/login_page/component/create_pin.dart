import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:loading_animation_widget/loading_animation_widget.dart';
import 'package:mobile_chaseapp/component/bottombar.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';

import '../../../component/numpad.dart';
import '../../../controller/update_controller.dart';
import '../../../utils/key_storage.dart';

class Create_pin extends StatefulWidget {
  final bool value;
  final ValueChanged<bool>? onchanged;
  final Future<String> Function(String pin)? onSubmitPin;

  const Create_pin({
    Key? key,
    required this.value,
    this.onchanged,
    this.onSubmitPin,
  }) : super(key: key);

  @override
  State<Create_pin> createState() => _Create_pinState();
}

class _Create_pinState extends State<Create_pin> {
  final _updateController = UpdateController();
  final TextEditingController controller = TextEditingController();

  static const int length = 6;

  Future<void> _showErrorDialog(String message) async {
    if (!mounted) {
      return;
    }

    await showDialog(
      context: context,
      builder: (context) {
        return AlertDialog(
          content: SizedBox(
            height: 200.h,
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Image.asset(
                  'assets/image/danger.png',
                  height: 50.h,
                  fit: BoxFit.cover,
                ),
                SizedBox(height: 20.h),
                Text(
                  message,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 19.sp,
                    color: Colors.grey.shade600,
                    fontWeight: FontWeight.normal,
                  ),
                ),
                SizedBox(height: 20.h),
                Center(
                  child: TextButton(
                    onPressed: () {
                      Navigator.of(context).pop();
                    },
                    child: Container(
                      decoration: BoxDecoration(
                        color: Colors.red,
                        borderRadius: BorderRadius.circular(5),
                      ),
                      child: Icon(
                        Icons.close,
                        size: 25.h,
                        color: Colors.white,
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
  }

  Future<void> onChange(String number) async {
    if (number.length == length) {
      await SecureStorageService().write(KeyStorage.pin, number);

      controller.clear();

      if (widget.onchanged != null) {
        widget.onchanged!(true);
      }
      setState(() {});
    }
  }

  Future<void> onChangeRe(String number) async {
    if (number.length != length) {
      return;
    }

    final pin = await SecureStorageService().read(KeyStorage.pin) ?? '';
    if (pin != number) {
      await _showErrorDialog(
        'รหัส PIN ไม่ถูกต้อง กรุณากรอก PIN ใหม่อีกครั้ง',
      );
      controller.clear();
      setState(() {});
      return;
    }

    final submitPin = widget.onSubmitPin;
    final result = submitPin != null
        ? await submitPin(number)
        : await _updateController.fetchUpdateProfile(
            pin: number,
          );

    if (result.isNotEmpty) {
      await _showErrorDialog(result);
      controller.clear();
      setState(() {});
      return;
    }

    if (!mounted) {
      return;
    }

    showDialog(
      barrierDismissible: false,
      context: context,
      builder: (BuildContext context) {
        return Center(
          child: LoadingAnimationWidget.twistingDots(
            leftDotColor: const Color.fromARGB(255, 246, 165, 3),
            rightDotColor: const Color.fromARGB(255, 224, 24, 24),
            size: 60,
          ),
        );
      },
    );

    await Future.delayed(const Duration(seconds: 3));

    if (!mounted) {
      return;
    }

    Navigator.pop(context);
    Navigator.pushReplacement(
      context,
      MaterialPageRoute(
        builder: (context) => const Bottombar(),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return WillPopScope(
      onWillPop: () async => false,
      child: Column(
        children: [
          Padding(
            padding: EdgeInsets.symmetric(
              vertical: 30.h,
              horizontal: 20.w,
            ),
            child: Column(
              children: [
                Text(
                  widget.value
                      ? 'ยืนยันรหัส PIN อีกครั้ง'
                      : 'สร้างรหัส PIN เพื่อใช้งาน',
                  style: TextStyle(
                    fontSize: 25.sp,
                    fontWeight: FontWeight.w500,
                    color: Colors.white,
                  ),
                ),
              ],
            ),
          ),
          Numpad(
            length: 6,
            onChange: !widget.value ? onChange : onChangeRe,
            isCreatePin: true,
          ),
        ],
      ),
    );
  }
}
