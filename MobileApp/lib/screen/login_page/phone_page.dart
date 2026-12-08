import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:mobile_chaseapp/controller/login_controller.dart';
import 'package:mobile_chaseapp/controller/otp_controller.dart';
import 'package:mobile_chaseapp/controller/update_controller.dart';
import 'package:mobile_chaseapp/screen/login_page/pin_page.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';
import 'package:pinput/pinput.dart';

import '../../controller/getprofile_controller.dart';
import '../../utils/key_storage.dart';
import '../piccode/pincode.dart';

class Phone_page extends StatefulWidget {
  final String? newphone;
  final String? clearpin;
  final String? idCard;
  final String? deviceToken;
  final String? maskedPhone;
  final bool useIdCardOtpFlow;

  const Phone_page({
    super.key,
    this.newphone,
    this.clearpin,
    this.idCard,
    this.deviceToken,
    this.maskedPhone,
    this.useIdCardOtpFlow = false,
  });

  @override
  State<Phone_page> createState() => _Phone_pageState();
}

class _Phone_pageState extends State<Phone_page> {
  final CreateOTPController createotpController = CreateOTPController();
  final UpdateController authController = UpdateController();
  final LoginController loginController = LoginController();

  String phoneNumber = '';
  int countdown = 60;
  String? getotpstatus;
  Timer? countdownTimer;

  bool get isLoginIdCardFlow =>
      widget.useIdCardOtpFlow &&
      widget.idCard != null &&
      widget.idCard!.isNotEmpty;

  String get displayPhoneNumber {
    if (phoneNumber.isEmpty) {
      return phoneNumber;
    }

    if (RegExp(r'[^0-9]').hasMatch(phoneNumber)) {
      return phoneNumber;
    }

    if (phoneNumber.length >= 10) {
      return phoneNumber.replaceAllMapped(
        RegExp(r'(\d{3})(\d{3})(\d+)'),
        (match) => '${match[1]}-${match[2]}-${match[3]}',
      );
    }

    return phoneNumber;
  }

  @override
  void initState() {
    super.initState();
    fetchProfileData();
    startCountdown();
  }

  @override
  void dispose() {
    countdownTimer?.cancel();
    createotpController.otpController.dispose();
    super.dispose();
  }

  Future<void> _showOtpMessage(String message) async {
    if (!mounted || message.isEmpty) {
      return;
    }

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
      ),
    );
  }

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
                    fontSize: 18.sp,
                    fontWeight: FontWeight.normal,
                  ),
                ),
                SizedBox(height: 20.h),
                Center(
                  child: TextButton(
                    onPressed: () {
                      Navigator.of(context).pop();
                      createotpController.otpController.clear();
                    },
                    child: Container(
                      decoration: BoxDecoration(
                        color: Colors.red,
                        borderRadius: BorderRadius.circular(21),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.all(8.0),
                        child: Icon(
                          Icons.close,
                          size: 20.h,
                          color: Colors.white,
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
  }

  Future<void> fetchProfileData() async {
    try {
      if (isLoginIdCardFlow) {
        if (!mounted) return;
        setState(() {
          phoneNumber =
              widget.maskedPhone ?? createotpController.loginMaskedPhone ?? '';
        });
        return;
      }

      if (widget.newphone != null && widget.newphone!.isNotEmpty) {
        if (!mounted) return;
        setState(() {
          phoneNumber = widget.newphone!;
        });
        await setOTP();
        return;
      }

      final profileController = ProfileController();
      final token = await SecureStorageService().getToken();
      if (token != null) {
        final profileData = await profileController.fetchProfileData();
        if (!mounted) return;
        setState(() {
          if (widget.newphone == null) {
            phoneNumber = profileData.user!.phone ?? '';
          } else {
            phoneNumber = widget.newphone!;
          }
        });

        if (widget.newphone == null) {
          await setOTP();
        }
      }
    } catch (_) {}
  }

  Future<String> setOTP() async {
    if (isLoginIdCardFlow) {
      final idCard = widget.idCard;
      if (idCard == null || idCard.isEmpty) {
        return 'ไม่สามารถส่ง OTP ได้ กรุณาลองใหม่อีกครั้ง';
      }

      final result = await createotpController.requestLoginOtpByIdCard(
        idCard: idCard,
      );

      if (result.isEmpty && mounted) {
        setState(() {
          phoneNumber =
              createotpController.loginMaskedPhone ?? widget.maskedPhone ?? '';
        });
      }

      return result;
    }

    if (phoneNumber.length != 10 || !phoneNumber.startsWith('0')) {
      return 'ไม่สามารถส่ง OTP ได้ กรุณาลองใหม่อีกครั้ง';
    }

    final sub = '66${phoneNumber.substring(1)}';
    getotpstatus = await createotpController.createPhoneOTP(phone: sub);
    return getotpstatus ?? '';
  }

  Future<String> verifyOtp(String otp) async {
    if (isLoginIdCardFlow) {
      final idCard = widget.idCard;
      if (idCard == null || idCard.isEmpty) {
        return 'ไม่สามารถตรวจสอบ OTP ได้ กรุณาลองใหม่อีกครั้ง';
      }

      return createotpController.verifyLoginOtpByIdCard(
        idCard: idCard,
        otp: otp,
      );
    }

    if (phoneNumber.length != 10 || !phoneNumber.startsWith('0')) {
      return 'ไม่สามารถตรวจสอบ OTP ได้ กรุณาลองใหม่อีกครั้ง';
    }

    final sub = '66${phoneNumber.substring(1)}';
    return createotpController.getOTP(
      phone: sub,
      otp: otp,
    );
  }

  void startCountdown() {
    countdownTimer?.cancel();
    setState(() {
      countdown = 60;
    });

    countdownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }

      if (countdown > 0) {
        setState(() {
          countdown--;
        });
      } else {
        timer.cancel();
      }
    });
  }

  Future<void> _handleOtpCompleted() async {
    getotpstatus = await verifyOtp(createotpController.otpController.text);

    if (getotpstatus == 'true') {
      final otpProofToken = createotpController.otpProofToken?.trim() ?? '';
      if (otpProofToken.isEmpty) {
        await _showErrorDialog(
          'ไม่สามารถยืนยันตัวตนได้ กรุณาลองใหม่อีกครั้ง',
        );
        return;
      }

      if (isLoginIdCardFlow) {
        final loginResult = await loginController.fetchLogin(
          widget.idCard!,
          widget.deviceToken,
          otpProofToken,
        );

        if (loginResult.isNotEmpty) {
          await _showErrorDialog(loginResult);
          return;
        }
      } else {
        final updateResult = await authController.fetchUpdateProfile(
          phone: authController.phoneNewController.text.isEmpty
              ? phoneNumber
              : authController.phoneNewController.text,
          otpProofToken: otpProofToken,
        );
        if (updateResult.isNotEmpty) {
          await _showErrorDialog(updateResult);
          return;
        }
      }

      if (widget.clearpin != null) {
        await SecureStorageService().delete(KeyStorage.pin);
      }

      final pinold = await SecureStorageService().read(KeyStorage.pin) ?? '';

      if (!mounted) {
        return;
      }

      if (pinold.isNotEmpty) {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(
            builder: (context) => PinCode(
              args: PinCodeArgs(isGotoNotif: false),
            ),
          ),
        );
      } else {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(
            builder: (context) => Pin_page(
              onBack: false,
              onSubmitPin: isLoginIdCardFlow
                  ? (pin) async => ''
                  : null,
            ),
          ),
        );
      }

      return;
    }

    final errorMessage =
        getotpstatus == null || getotpstatus == 'false' || getotpstatus!.isEmpty
            ? 'รหัส OTP ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง'
            : getotpstatus!;

    await _showErrorDialog(errorMessage);
  }

  @override
  Widget build(BuildContext context) {
    final defaultPinTheme = PinTheme(
      width: 50.w,
      height: 50.h,
      textStyle: TextStyle(fontSize: 22.sp, color: Colors.black),
      decoration: BoxDecoration(
        color: Colors.grey.shade200,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: Colors.transparent),
      ),
    );

    final width = MediaQuery.of(context).size.width;
    final query = MediaQuery.of(context);

    return MediaQuery(
      data: query.copyWith(
        // ignore: deprecated_member_use
        textScaler: TextScaler.linear(query.textScaleFactor.clamp(1.0, 1.0)),
      ),
      child: GestureDetector(
        onTap: () => FocusScope.of(context).unfocus(),
        child: Scaffold(
          body: Stack(
            children: [
              SingleChildScrollView(
                child: Column(
                  children: [
                    Container(
                      width: double.infinity,
                      height: 130.h + kToolbarHeight,
                      decoration: const BoxDecoration(
                        image: DecorationImage(
                          image: AssetImage('assets/image/bglogin.png'),
                          fit: BoxFit.cover,
                          alignment: Alignment.topCenter,
                        ),
                        borderRadius: BorderRadius.vertical(
                          bottom: Radius.circular(20),
                        ),
                      ),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(
                            'ยืนยัน OTP',
                            style: TextStyle(
                              fontSize: 32.sp,
                              fontWeight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                          SizedBox(height: 20.h),
                          Text(
                            'ยืนยัน OTP เพื่อเข้าสู่ระบบ',
                            style: TextStyle(
                              fontSize: 22.sp,
                              fontWeight: FontWeight.w400,
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Padding(
                      padding: EdgeInsets.symmetric(
                        vertical: 25.h,
                        horizontal: 15.w,
                      ),
                      child: Column(
                        children: [
                          Text(
                            'OTP จะถูกส่งไปยังหมายเลข',
                            style: TextStyle(
                              fontSize: 20.sp,
                              fontWeight: FontWeight.w400,
                              color: Colors.grey.shade500,
                            ),
                          ),
                          SizedBox(height: 10.h),
                          Container(
                            width: width,
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(10),
                              color: Colors.grey.shade200,
                            ),
                            child: Padding(
                              padding: const EdgeInsets.all(20),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Text(
                                    displayPhoneNumber,
                                    style: TextStyle(
                                      fontSize: 23.sp,
                                      fontWeight: FontWeight.w500,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    SizedBox(height: 20.h),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceAround,
                      children: [
                        Row(
                          children: [
                            Text(
                              'ขอ OTP ใหม่อีกครั้ง',
                              style: TextStyle(
                                fontSize: 17.sp,
                                color: Colors.grey.shade500,
                              ),
                            ),
                            SizedBox(width: 8.w),
                            countdown > 0
                                ? Text(
                                    '${countdown.toString()} วินาที',
                                    style: TextStyle(
                                      fontSize: 20.sp,
                                      color: Colors.red,
                                    ),
                                  )
                                : GestureDetector(
                                    onTap: () async {
                                      if (countdown != 0) {
                                        return;
                                      }

                                      final otpResult = await setOTP();
                                      if (otpResult.isEmpty) {
                                        startCountdown();
                                      } else {
                                        await _showOtpMessage(otpResult);
                                      }
                                    },
                                    child: Text(
                                      'กดที่นี่เพื่อขอ OTP ใหม่',
                                      style: TextStyle(
                                        fontSize: 15.sp,
                                        color: const Color(0xFF395D5D),
                                        decoration: TextDecoration.underline,
                                      ),
                                    ),
                                  ),
                          ],
                        ),
                      ],
                    ),
                    SizedBox(height: 20.h),
                    Pinput(
                      length: 6,
                      controller: createotpController.otpController,
                      defaultPinTheme: defaultPinTheme.copyWith(
                        decoration: defaultPinTheme.decoration!.copyWith(
                          color: const Color(0xFFF395D5D),
                        ),
                        textStyle: TextStyle(
                          color: Colors.white,
                          fontSize: 25.sp,
                        ),
                      ),
                      focusedPinTheme: defaultPinTheme.copyWith(
                        decoration: defaultPinTheme.decoration!.copyWith(
                          border: Border.all(
                            color: const Color(0xFFF395D5D),
                          ),
                          color: const Color(0xFFF395D5D),
                        ),
                        textStyle: TextStyle(
                          color: Colors.white,
                          fontSize: 25.sp,
                        ),
                      ),
                      onCompleted: (_) async {
                        await _handleOtpCompleted();
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
