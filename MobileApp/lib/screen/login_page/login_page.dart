import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:mobile_chaseapp/component/bottombar.dart';
import 'package:mobile_chaseapp/controller/login_controller.dart';
import 'package:mobile_chaseapp/controller/otp_controller.dart';
import 'package:mobile_chaseapp/firebase_cloud_messaging_provider.dart';
import 'package:mobile_chaseapp/screen/login_page/accept_rule.dart';
import 'package:mobile_chaseapp/screen/login_page/phone_page.dart';
import 'package:mobile_chaseapp/utils/my_constant.dart';
import 'package:mobile_chaseapp/utils/responsive_width__context.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../component/textfield.dart';

class Login extends StatefulWidget {
  const Login({super.key});

  @override
  State<Login> createState() => _LoginState();
}

class _LoginState extends State<Login> {
  LoginController authController = LoginController();
  final _formKey = GlobalKey<FormState>();
  final CreateOTPController createotpController = CreateOTPController();

  String? errorTextIdCard;
  bool _isSubmitting = false;

  String _normalizeDigits(String value) {
    return value.replaceAll(RegExp(r'\D'), '');
  }

  Future<void> openlaunchUrl(String url) async {
    try {
      final uri = Uri.parse(url);
      bool canLaunchUrlResult = await canLaunchUrl(uri);
      if (canLaunchUrlResult) {
        await launchUrl(uri, mode: LaunchMode.externalApplication);
      } else {
        throw 'Could not launch $url';
      }
    } catch (error) {
      if (kDebugMode) {
        // print('Error launching URL: $error');
      }
    }
  }

  Future<bool> onWillPop() async {
    return false;
  }

  Future<void> _submitLogin() async {
    if (_isSubmitting) {
      return;
    }

    FocusScope.of(context).unfocus();

    setState(() {
      _isSubmitting = true;
    });

    var didNavigate = false;

    try {
      final firebaseToken = await FirebaseCloudMessagingProvider.getToken;
      final idCard = _normalizeDigits(
        authController.id_cardController.text.trim(),
      );

      if (authController.id_cardController.text != idCard) {
        authController.id_cardController.value =
            authController.id_cardController.value.copyWith(
          text: idCard,
          selection: TextSelection.collapsed(offset: idCard.length),
        );
      }

      setState(() {
        if (idCard.isEmpty || idCard.length < 13) {
          errorTextIdCard = 'กรุณากรอกบัตรประชาชนให้ครบ';
        } else {
          errorTextIdCard = null;
        }
      });

      if (errorTextIdCard != null) {
        return;
      }

      final otpRequestResult =
          await createotpController.requestLoginOtpByIdCard(
        idCard: idCard,
      );

      if (otpRequestResult.isNotEmpty) {
        if (!mounted) {
          return;
        }
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(otpRequestResult),
          ),
        );
        return;
      }

      final maskedPhone = createotpController.loginMaskedPhone ??
          CreateOTPController.defaultLoginMaskedPhone;
      if (maskedPhone.isEmpty) {
        if (!mounted) {
          return;
        }
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('ไม่สามารถส่ง OTP ได้ กรุณาลองใหม่อีกครั้ง'),
          ),
        );
        return;
      }

      authController.deviceController.text = firebaseToken;

      if (!mounted) {
        return;
      }

      didNavigate = true;
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (context) => Phone_page(
            idCard: idCard,
            deviceToken: authController.deviceController.text,
            maskedPhone: maskedPhone,
            useIdCardOtpFlow: true,
          ),
        ),
      );
    } catch (_) {
      if (!mounted) {
        return;
      }

      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('ไม่สามารถดำเนินการต่อได้ กรุณาลองใหม่อีกครั้ง'),
        ),
      );
    } finally {
      if (mounted && !didNavigate) {
        setState(() {
          _isSubmitting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    double width = MediaQuery.of(context).size.width;

    return MediaQuery.withClampedTextScaling(
      minScaleFactor: 1,
      maxScaleFactor: 1,
      child: GestureDetector(
        onTap: () => FocusScope.of(context).unfocus(),
        child: PopScope(
          onPopInvokedWithResult: (didPop, _) async =>
              await onWillPop().catchError(
            (error) {
              if (kDebugMode) {
                // print('error ===>> onWillPop: $error');
              }
              return false;
            },
          ),
          child: Scaffold(
            body: Stack(
              children: [
                SingleChildScrollView(
                  child: Column(
                    children: [
                      Container(
                        width: double.infinity,
                        height:
                            ResponsiveWidthContext.isMobileFoldVertical(context)
                                ? 130.h + kToolbarHeight
                                : 140.h + kToolbarHeight,
                        decoration: const BoxDecoration(
                          image: DecorationImage(
                            image: AssetImage('assets/image/bglogin.png'),
                            fit: BoxFit.cover,
                            alignment: Alignment.center,
                          ),
                          borderRadius: BorderRadius.vertical(
                            bottom: Radius.circular(20),
                          ),
                        ),
                        child: Column(
                          children: [
                            SizedBox(
                              height:
                                  ResponsiveWidthContext.isMobileFoldVertical(
                                          context)
                                      ? 40
                                      : 60,
                            ),
                            Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                              ),
                              child: Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  SizedBox(
                                    width: 30,
                                    child: IconButton(
                                      icon: Icon(
                                        Icons.arrow_back_ios_new,
                                        size: MyConstant.setMediaQueryWidth(
                                          context,
                                          25,
                                        ),
                                        color: Colors.white,
                                      ),
                                      onPressed: _isSubmitting
                                          ? null
                                          : () {
                                              Navigator.pushReplacement(
                                                context,
                                                MaterialPageRoute(
                                                  builder: (context) =>
                                                      const Bottombar(),
                                                ),
                                              );
                                            },
                                    ),
                                  ),
                                  Text(
                                    'ยินดีต้อนรับ',
                                    style: TextStyle(
                                      fontSize: MyConstant.setMediaQueryWidth(
                                        context,
                                        32,
                                      ),
                                      fontWeight: FontWeight.w700,
                                      color: Colors.white,
                                    ),
                                  ),
                                  const SizedBox(
                                    width: 30,
                                  )
                                ],
                              ),
                            ),
                            const SizedBox(
                              height: 15,
                            ),
                            Text(
                              'ลงชื่อเข้าใช้บัญชีของคุณ',
                              style: TextStyle(
                                fontSize:
                                    MyConstant.setMediaQueryWidth(context, 22),
                                fontWeight: FontWeight.w400,
                                color: Colors.white,
                              ),
                            ),
                            SizedBox(
                              height: 10.h,
                            ),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                CircleAvatar(
                                  backgroundColor: Colors.white,
                                  radius: 15.h,
                                  child: Image.asset(
                                    'assets/image/icon_a.png',
                                    fit: BoxFit.cover,
                                    height: 15.h,
                                  ),
                                ),
                                SizedBox(
                                  width: 10.w,
                                ),
                                Text(
                                  'Chase Asia PCL',
                                  style: TextStyle(
                                    fontSize: MyConstant.setMediaQueryWidth(
                                      context,
                                      20,
                                    ),
                                    fontWeight: FontWeight.w400,
                                    color: Colors.white,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      SizedBox(
                        height: 30.h,
                      ),
                      Form(
                        key: _formKey,
                        child: Column(
                          children: [
                            Padding(
                              padding: EdgeInsets.symmetric(
                                vertical: 20.h,
                                horizontal: 20.w,
                              ),
                              child: textField(
                                'หมายเลขบัตรประชาชน',
                                hintStyle: TextStyle(
                                  fontSize: MyConstant.setMediaQueryWidth(
                                    context,
                                    25,
                                  ),
                                  fontWeight: FontWeight.w400,
                                ),
                                controller: authController.id_cardController,
                                keyboardType: TextInputType.number,
                                inputFormatter: [
                                  FilteringTextInputFormatter.digitsOnly,
                                ],
                                width: width,
                                autoFocus: false,
                                maxLength: 13,
                                fontSize: 25,
                                prefixIcon: Padding(
                                  padding: EdgeInsets.symmetric(
                                    horizontal: 20.w,
                                  ),
                                  child: Icon(
                                    Icons.credit_card_outlined,
                                    size: MyConstant.setMediaQueryWidth(
                                      context,
                                      25,
                                    ),
                                    color: const Color(0xFF395D5D),
                                  ),
                                ),
                                contentPadding: const EdgeInsets.all(10).h,
                                errorText: errorTextIdCard,
                                onChanged: (value) {
                                  final normalized = _normalizeDigits(value);
                                  if (normalized != value) {
                                    authController.id_cardController.value =
                                        authController.id_cardController.value
                                            .copyWith(
                                      text: normalized,
                                      selection: TextSelection.collapsed(
                                        offset: normalized.length,
                                      ),
                                    );
                                  }

                                  setState(() {
                                    if (normalized.isEmpty) {
                                      errorTextIdCard = 'กรุณากรอกบัตรประชาชน';
                                    } else if (normalized.length < 13) {
                                      errorTextIdCard =
                                          'กรุณากรอกบัตรประชาชนให้ครบ';
                                    } else {
                                      errorTextIdCard = null;
                                    }
                                  });
                                },
                              ),
                            ),
                            Padding(
                              padding: EdgeInsets.symmetric(horizontal: 20.w),
                              child: Container(
                                width: width,
                                padding: EdgeInsets.all(14.w),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFF2F6F6),
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(
                                    color: const Color(0xFFD7E4E3),
                                  ),
                                ),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Icon(
                                      Icons.info_outline,
                                      color: const Color(0xFF395D5D),
                                      size: 20.sp,
                                    ),
                                    SizedBox(width: 10.w),
                                    Expanded(
                                      child: Text(
                                        'กรอกเลขบัตรประชาชนแล้วระบบจะส่ง OTP ไปยังเบอร์มือถือที่ลงทะเบียนไว้โดยอัตโนมัติ',
                                        style: TextStyle(
                                          fontSize:
                                              MyConstant.setMediaQueryWidth(
                                                  context, 16),
                                          height: 1.4,
                                          color: const Color(0xFF395D5D),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      Row(
                        children: [
                          Expanded(
                            child: Padding(
                              padding: EdgeInsets.symmetric(
                                horizontal: 20.w,
                                vertical: 20.h,
                              ),
                              child: ElevatedButton(
                                onPressed: _isSubmitting
                                    ? null
                                    : () async {
                                        await _submitLogin();
                                      },
                                style: ButtonStyle(
                                  backgroundColor:
                                      WidgetStateProperty.resolveWith<Color>(
                                    (states) {
                                      if (states
                                          .contains(WidgetState.disabled)) {
                                        return const Color(0xFF8AA3A1);
                                      }
                                      return const Color(0xFF103533);
                                    },
                                  ),
                                  shape: WidgetStateProperty.all<
                                      RoundedRectangleBorder>(
                                    RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                  ),
                                ),
                                child: Padding(
                                  padding: const EdgeInsets.all(5).h,
                                  child: Row(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: [
                                      if (_isSubmitting) ...[
                                        SizedBox(
                                          width: 20.w,
                                          height: 20.w,
                                          child:
                                              const CircularProgressIndicator(
                                            strokeWidth: 2.4,
                                            valueColor:
                                                AlwaysStoppedAnimation<Color>(
                                              Colors.white,
                                            ),
                                          ),
                                        ),
                                        SizedBox(width: 12.w),
                                      ],
                                      Text(
                                        _isSubmitting
                                            ? 'กำลังส่ง OTP'
                                            : 'เข้าสู่ระบบ',
                                        style: TextStyle(
                                          fontSize:
                                              MyConstant.setMediaQueryWidth(
                                            context,
                                            25,
                                          ),
                                          fontWeight: FontWeight.w500,
                                          color: Colors.white,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                      SizedBox(
                        height: 10.h,
                      ),
                      Padding(
                        padding: const EdgeInsets.only(
                          left: 20,
                          right: 20,
                        ).w,
                        child: Container(
                          decoration: const BoxDecoration(
                            border: Border(
                              bottom: BorderSide(
                                color: Color.fromARGB(255, 217, 217, 217),
                              ),
                            ),
                          ),
                        ),
                      ),
                      SizedBox(
                        height: 10.h,
                      ),
                      Row(
                        children: [
                          Expanded(
                            child: Padding(
                              padding: EdgeInsets.symmetric(
                                horizontal: 20.w,
                                vertical: 20.h,
                              ),
                              child: ElevatedButton(
                                onPressed: _isSubmitting
                                    ? null
                                    : () async {
                                        Navigator.push(
                                          context,
                                          MaterialPageRoute(
                                            builder: (context) =>
                                                const Accept_rule(),
                                          ),
                                        );
                                      },
                                style: ButtonStyle(
                                  backgroundColor:
                                      WidgetStateProperty.resolveWith<Color>(
                                    (states) {
                                      if (states
                                          .contains(WidgetState.disabled)) {
                                        return const Color(0xFFF0F2F2);
                                      }
                                      return const Color(0xFFe2e7e7);
                                    },
                                  ),
                                  shape: WidgetStateProperty.all<
                                      RoundedRectangleBorder>(
                                    RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                  ),
                                ),
                                child: Padding(
                                  padding: const EdgeInsets.all(5).h,
                                  child: Text(
                                    'ลงทะเบียน',
                                    style: TextStyle(
                                      fontSize: MyConstant.setMediaQueryWidth(
                                        context,
                                        25,
                                      ),
                                      fontWeight: FontWeight.w500,
                                      color: const Color(0xFF103533),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                      SizedBox(
                        height: 15.h,
                      ),
                      Padding(
                        padding: EdgeInsets.symmetric(horizontal: 25.w),
                        child: Row(
                          children: [
                            Text(
                              Localizations.localeOf(context).languageCode ==
                                      'th'
                                  ? 'เงื่อนไขและความปลอดภัย'
                                  : 'Conditions and safety',
                              style: TextStyle(
                                fontSize:
                                    MyConstant.setMediaQueryWidth(context, 22),
                                fontWeight: FontWeight.normal,
                              ),
                            ),
                          ],
                        ),
                      ),
                      InkWell(
                        onTap: () {
                          openlaunchUrl(
                            'https://www.chase.co.th/en/privacy-policy',
                          ).catchError((error) {
                            if (kDebugMode) {
                              // print('Error launching URL: $error');
                            }
                          });
                        },
                        child: Padding(
                          padding: EdgeInsets.only(left: 25.w),
                          child: Row(
                            children: [
                              Flexible(
                                child: Text(
                                  'https://www.chase.co.th/en/privacy-policy',
                                  style: TextStyle(
                                    fontSize: MyConstant.setMediaQueryWidth(
                                      context,
                                      21,
                                    ),
                                    color: Colors.blue.shade800,
                                    decoration: TextDecoration.underline,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
