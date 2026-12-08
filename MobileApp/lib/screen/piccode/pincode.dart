import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:mobile_chaseapp/component/bottombar.dart';
import 'package:mobile_chaseapp/screen/homepage/notify.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';

import '../../../component/numpad.dart';
import '../../../utils/key_storage.dart';

class PinCodeArgs {
  final bool isGotoNotif;

  const PinCodeArgs({
    this.isGotoNotif = false,
  });
}

class PinCode extends StatefulWidget {
  static const routeName = "PinCode";
  final PinCodeArgs? args;

  const PinCode({
    super.key,
    this.args,
  });

  @override
  State<PinCode> createState() => _PinCodeState();
}

class _PinCodeState extends State<PinCode> {
  static const int length = 6;

  Future<void> onChange(String number) async {
    if (number.length != length) {
      return;
    }

    final pin = await SecureStorageService().read(KeyStorage.pin) ?? '';

    if (pin == number) {
      if (!mounted) {
        return;
      }

      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (context) => widget.args?.isGotoNotif == true
              ? const Notify(isFromFCM: true)
              : const Bottombar(),
        ),
      );
    } else {
      if (!mounted) {
        return;
      }

      showDialog(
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
                    'รหัส PIN ไม่ถูกต้อง กรุณากรอก PIN ใหม่อีกครั้ง',
                    style: TextStyle(
                      fontSize: 19.sp,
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

    setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.of(context).size.width;

    return WillPopScope(
      onWillPop: () async => false,
      child: Scaffold(
        resizeToAvoidBottomInset: false,
        body: Stack(
          children: [
            Column(
              children: [
                Container(
                  width: double.infinity,
                  height: 160.h + kToolbarHeight,
                  decoration: const BoxDecoration(
                    image: DecorationImage(
                      image: AssetImage('assets/image/bgpin.jpg'),
                      fit: BoxFit.cover,
                      alignment: Alignment.center,
                    ),
                  ),
                  child: Center(
                    child: Image.asset(
                      'assets/image/g_logo.png',
                      fit: BoxFit.cover,
                      height: 110.h,
                    ),
                  ),
                ),
              ],
            ),
            Container(
              width: width,
              margin: const EdgeInsets.only(top: kToolbarHeight + 130).h,
              decoration: const BoxDecoration(
                color: Color(0xFF395D5D),
                borderRadius: BorderRadius.only(
                  topLeft: Radius.circular(20),
                  topRight: Radius.circular(20),
                ),
              ),
              child: Column(
                children: [
                  SizedBox(height: 20.h),
                  Text(
                    'กรุณากรอก PIN เพื่อใช้งาน',
                    style: TextStyle(
                      fontSize: 23.sp,
                      fontWeight: FontWeight.w500,
                      color: Colors.white,
                    ),
                  ),
                  SizedBox(height: 5.h),
                  Numpad(
                    length: 6,
                    onChange: onChange,
                  ),
                ],
              ),
            )
          ],
        ),
      ),
    );
  }
}
