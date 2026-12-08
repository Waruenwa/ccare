import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:mobile_chaseapp/controller/getprofile_controller.dart';
import 'package:mobile_chaseapp/controller/update_controller.dart';
import 'package:mobile_chaseapp/screen/login_page/phone_page.dart';
import 'package:mobile_chaseapp/utils/my_constant.dart';

class Forget_phone extends StatefulWidget {
  const Forget_phone({super.key});

  @override
  State<Forget_phone> createState() => _Forget_phoneState();
}

class _Forget_phoneState extends State<Forget_phone> {
  final UpdateController authController = UpdateController();
  final ProfileController _profileController = ProfileController();
  final _formKey = GlobalKey<FormState>();

  String? _currentPhone;
  String? validator;
  String? validator1;
  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();
    _loadCurrentPhone();
  }

  Future<void> _loadCurrentPhone() async {
    final profile = await _profileController.fetchProfileData();
    final phone = profile.user?.phone?.trim();
    if (!mounted) {
      return;
    }

    setState(() {
      _currentPhone = phone == null || phone.isEmpty ? null : phone;
    });
  }

  bool _isValidPhone(String phone) {
    return RegExp(r'^0\d{9}$').hasMatch(phone);
  }

  Future<void> _submit() async {
    if (_isSubmitting) {
      return;
    }

    final oldPhone = authController.phoneController.text.trim();
    final newPhone = authController.phoneNewController.text.trim();

    setState(() {
      validator = null;
      validator1 = null;
    });

    if (!_isValidPhone(oldPhone)) {
      setState(() {
        validator = 'กรุณากรอกเบอร์โทรศัพท์เดิมให้ถูกต้อง';
      });
      return;
    }

    if (!_isValidPhone(newPhone)) {
      setState(() {
        validator1 = 'กรุณากรอกเบอร์โทรศัพท์ใหม่ให้ถูกต้อง';
      });
      return;
    }

    if (_currentPhone == null || _currentPhone!.isEmpty) {
      await _loadCurrentPhone();
    }

    if (_currentPhone == null || _currentPhone != oldPhone) {
      setState(() {
        validator = 'เบอร์โทรศัพท์เดิมไม่ตรงกับข้อมูลบัญชี';
      });
      return;
    }

    if (newPhone == oldPhone) {
      setState(() {
        validator1 = 'เบอร์โทรศัพท์ใหม่ต้องไม่ซ้ำเบอร์เดิม';
      });
      return;
    }

    _isSubmitting = true;
    try {
      if (!mounted) {
        return;
      }

      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => Phone_page(newphone: newPhone),
        ),
      );
      return;

      // ignore: dead_code
      const newPhoneExists = false;
      if (newPhoneExists) {
        if (!mounted) {
          return;
        }
        setState(() {
          validator1 = 'มีเบอร์มือถือนี้ในระบบแล้ว';
        });
        return;
      }

      if (!mounted) {
        return;
      }

      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => Phone_page(newphone: newPhone),
        ),
      );
    } finally {
      _isSubmitting = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    double width = MediaQuery.of(context).size.width;

    return GestureDetector(
      onTap: () {
        FocusScope.of(context).unfocus();
      },
      child: Scaffold(
        body: SingleChildScrollView(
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
                    Row(
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            IconButton(
                              icon: Icon(
                                Icons.arrow_back,
                                size:
                                    MyConstant.setMediaQueryWidth(context, 30),
                                color: Colors.white,
                              ),
                              onPressed: () {
                                Navigator.of(context).pop();
                              },
                            ),
                          ],
                        ),
                        SizedBox(
                          width: 25.w,
                        ),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Text(
                              'เปลี่ยนหมายเลขโทรศัพท์',
                              style: TextStyle(
                                fontSize: 30.sp,
                                fontWeight: FontWeight.w700,
                                color: Colors.white,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                    SizedBox(
                      height: 15.h,
                    ),
                    Text(
                      'เปลี่ยนหมายเลขโทรศัพท์เพื่อเข้าสู่ระบบ',
                      style: TextStyle(
                        fontSize: 22.sp,
                        fontWeight: FontWeight.w400,
                        color: Colors.white,
                      ),
                    ),
                  ],
                ),
              ),
              SizedBox(
                height: 20.h,
              ),
              Form(
                key: _formKey,
                child: Padding(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 20, vertical: 15),
                  child: Column(
                    children: [
                      TextFormField(
                        controller: authController.phoneController,
                        style: TextStyle(fontSize: 20.sp),
                        inputFormatters: [
                          FilteringTextInputFormatter.digitsOnly,
                        ],
                        decoration: InputDecoration(
                          prefixIcon: Padding(
                            padding: EdgeInsets.symmetric(horizontal: 10.w),
                            child: Icon(
                              Icons.phone,
                              size: MyConstant.setMediaQueryWidth(context, 30),
                              color: const Color.fromARGB(255, 20, 99, 95),
                            ),
                          ),
                          labelText: 'กรุณากรอกเบอร์โทรศัพท์เดิม',
                          labelStyle: TextStyle(
                            fontSize:
                                MyConstant.setMediaQueryWidth(context, 23),
                            color: Colors.grey.shade700,
                          ),
                          hintText: 'กรุณากรอกเบอร์โทรศัพท์เดิม',
                          hintStyle: const TextStyle(
                            color: Colors.grey,
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderSide: BorderSide(
                              color: Colors.grey.shade300,
                              width: 1.0,
                            ),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderSide: BorderSide(
                              color: Colors.grey.shade300,
                              width: 1.0,
                            ),
                          ),
                          errorText: validator,
                          errorStyle: TextStyle(
                            fontSize: 18.sp,
                            color: Colors.red,
                          ),
                        ),
                        cursorColor: Colors.grey.shade400,
                        keyboardType: TextInputType.phone,
                        maxLength: 10,
                        onChanged: (_) {
                          if (validator != null) {
                            setState(() {
                              validator = null;
                            });
                          }
                        },
                      ),
                      SizedBox(height: 20.h),
                      TextFormField(
                        controller: authController.phoneNewController,
                        style: TextStyle(fontSize: 20.sp),
                        inputFormatters: [
                          FilteringTextInputFormatter.digitsOnly,
                        ],
                        decoration: InputDecoration(
                          prefixIcon: Padding(
                            padding: EdgeInsets.symmetric(horizontal: 10.w),
                            child: Icon(
                              Icons.phone,
                              size: MyConstant.setMediaQueryWidth(context, 30),
                              color: const Color.fromARGB(255, 20, 99, 95),
                            ),
                          ),
                          labelText: 'กรุณากรอกเบอร์โทรศัพท์ใหม่',
                          labelStyle: TextStyle(
                            fontSize:
                                MyConstant.setMediaQueryWidth(context, 23),
                            color: Colors.grey.shade700,
                          ),
                          hintText: 'กรุณากรอกเบอร์โทรศัพท์ใหม่',
                          hintStyle: const TextStyle(
                            color: Colors.grey,
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderSide: BorderSide(
                              color: Colors.grey.shade300,
                              width: 1.0,
                            ),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderSide: BorderSide(
                              color: Colors.grey.shade300,
                              width: 1.0,
                            ),
                          ),
                          errorText: validator1,
                          errorStyle: TextStyle(
                            fontSize: 18.sp,
                            color: Colors.red,
                          ),
                        ),
                        keyboardType: TextInputType.number,
                        maxLength: 10,
                        onChanged: (_) {
                          if (validator1 != null) {
                            setState(() {
                              validator1 = null;
                            });
                          }
                        },
                      ),
                      SizedBox(height: 30.h),
                      ElevatedButton(
                        onPressed: _submit,
                        style: ButtonStyle(
                          fixedSize: MaterialStateProperty.all<Size>(
                            Size(width, 60),
                          ),
                          backgroundColor: MaterialStateProperty.all<Color>(
                            const Color(0xFF103533),
                          ),
                          shape:
                              MaterialStateProperty.all<RoundedRectangleBorder>(
                            RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10),
                            ),
                          ),
                        ),
                        child: Text(
                          _isSubmitting ? 'กำลังตรวจสอบ...' : 'บันทึกข้อมูล',
                          style: TextStyle(
                            fontSize:
                                MyConstant.setMediaQueryWidth(context, 28),
                            fontWeight: FontWeight.w400,
                            color: Colors.white,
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
      ),
    );
  }
}
