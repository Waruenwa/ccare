import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:mobile_chaseapp/controller/getinterestuser_controller.dart';
import 'package:mobile_chaseapp/model/respon_interestuser.dart';
import 'package:mobile_chaseapp/utils/key_storage.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';
import 'package:mobile_chaseapp/utils/my_constant.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FormOther extends StatefulWidget {
  const FormOther({super.key});

  @override
  State<FormOther> createState() => _FormOtherState();
}

class _FormOtherState extends State<FormOther> {
  final InterestUserController interestusercontroller =
      InterestUserController();

  final TextEditingController _phoneController = TextEditingController();
  final TextEditingController _detailController = TextEditingController();
  String? _selectedController;

  final _formKey = GlobalKey<FormState>();

  String? name;
  String? surname;
  String? idcard;

  // String? validator1;
  // String? validator2;
  // String? validator3;

  bool isLoading = false;

  final List<String> _options = [
    "ขอเข้าร่วมโครงการส่วนลดเพื่อปิดจบหนี้",
    "ขอผ่อนชำระเพื่อลดค่าใช้จ่าย",
    "ขอปรับปรุงโครงสร้างหนี้",
    "แจ้งปัญหาการใช้งานแอปพลิเคชัน",
    "ติดต่อเรื่องอื่นๆ",
  ];

  Future<void> fetchProfileName() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      name = prefs.getString(KeyStorage.name);
      surname = prefs.getString(KeyStorage.surname);
      idcard = await SecureStorageService().getIdCard();
      setState(() {});
    } catch (error) {
      // Handle error if fetching profile data fails
    }
    return;
  }

  @override
  void initState() {
    super.initState();
    fetchProfileName();
  }

  Future<bool> onWillPop() async {
    return false;
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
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
        child: Scaffold(
          appBar: AppBar(
            backgroundColor: const Color.fromARGB(255, 11, 78, 74),
            foregroundColor: Colors.white,
            title: Text('ติดต่อเรา'),
            centerTitle: true,
            leading: IconButton(
              icon: Icon(Icons.arrow_back),
              onPressed: () {
                Navigator.pop(context);
              },
            ),
          ),
          body: SingleChildScrollView(
            child: Column(
              children: [
                Padding(
                  padding: const EdgeInsets.symmetric(
                    vertical: 20,
                    horizontal: 10,
                  ),
                  child: Form(
                    key: _formKey,
                    child: Column(
                      children: [
                        Row(
                          children: [
                            Text(
                              'แบบฟอร์มติดต่อเจ้าหน้าที่',
                              style: TextStyle(
                                fontSize:
                                    MyConstant.setMediaQueryWidth(context, 22),
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ],
                        ),
                        const Divider(
                          color: Colors.orange,
                          thickness: 1,
                          height: 20,
                        ),
                        const SizedBox(
                          height: 10,
                        ),
                        TextFormField(
                          controller: _phoneController,
                          decoration: InputDecoration(
                            labelText: "เบอร์โทรศัพท์",
                            labelStyle: TextStyle(
                              fontSize:
                                  MyConstant.setMediaQueryWidth(context, 20),
                              color: Colors.grey.shade700,
                            ),
                            prefixIcon: Icon(
                              Icons.phone,
                              size: MyConstant.setMediaQueryWidth(context, 26),
                              color: Color.fromARGB(255, 20, 99, 95),
                            ),
                            border: OutlineInputBorder(),
                            hintStyle: const TextStyle(
                              color: Colors.grey,
                            ),
                            enabledBorder: OutlineInputBorder(
                              borderSide: BorderSide(
                                color: Colors.grey,
                                width: 1.0,
                              ),
                            ),
                            focusedBorder: OutlineInputBorder(
                              borderSide: BorderSide(
                                color: Colors.grey,
                                width: 1.0,
                              ),
                            ),
                          ),
                          cursorColor: Colors.grey.shade400,
                          keyboardType: TextInputType.number,
                          maxLength: 10,
                          inputFormatters: [
                            FilteringTextInputFormatter.digitsOnly
                          ],
                          validator: (value) {
                            if (value == null || value.isEmpty) {
                              return 'กรุณากรอกเบอร์โทรศัพท์';
                            } else if (value.length < 10) {
                              return 'กรุณากรอกเบอร์โทรศัพท์ให้ครบ 10 หลัก';
                            }
                            return null;
                          },
                        ),
                        const SizedBox(
                          height: 10,
                        ),
                        DropdownButtonFormField<String>(
                          decoration: InputDecoration(
                            labelText: "เรื่องที่ต้องการติดต่อ",
                            labelStyle: TextStyle(
                              fontSize:
                                  MyConstant.setMediaQueryWidth(context, 20),
                              color: Colors.grey.shade700,
                            ),
                            border: OutlineInputBorder(),
                            hintStyle: const TextStyle(
                              color: Colors.grey,
                            ),
                            enabledBorder: OutlineInputBorder(
                              borderSide: BorderSide(
                                color: Colors.grey,
                                width: 1.0,
                              ),
                            ),
                            focusedBorder: OutlineInputBorder(
                              borderSide: BorderSide(
                                color: Colors.grey,
                                width: 1.0,
                              ),
                            ),
                          ),
                          value: _selectedController,
                          items: _options.map((String option) {
                            return DropdownMenuItem<String>(
                              value: option,
                              child: Text(option),
                            );
                          }).toList(),
                          onChanged: (value) {
                            setState(() {
                              _selectedController = value;
                              // print("User selected: $_selectedController");
                            });
                          },
                          validator: (value) {
                            if (value == null || value.isEmpty) {
                              return "กรุณาเลือกตัวเลือก";
                            }
                            return null;
                          },
                        ),
                        SizedBox(
                          height: 20.h,
                        ),
                        TextFormField(
                          controller: _detailController,
                          decoration: InputDecoration(
                            labelText: "กรุณาระบุรายละเอียดเพิ่มเติม",
                            labelStyle: TextStyle(
                              fontSize:
                                  MyConstant.setMediaQueryWidth(context, 20),
                              color: Colors.grey.shade700,
                            ),
                            border: OutlineInputBorder(),
                            hintStyle: TextStyle(
                              color: Colors.grey,
                            ),
                            enabledBorder: OutlineInputBorder(
                              borderSide: BorderSide(
                                color: Colors.grey,
                                width: 1.0,
                              ),
                            ),
                            focusedBorder: OutlineInputBorder(
                              borderSide: BorderSide(
                                color: Colors.grey,
                                width: 1.0,
                              ),
                            ),
                          ),
                          maxLines: 8,
                          cursorColor: Colors.grey.shade400,
                          keyboardType: TextInputType.multiline,
                          validator: (value) {
                            if (value == null || value.isEmpty) {
                              return "กรุณากรอกข้อความ";
                            }
                            return null;
                          },
                        ),
                        const SizedBox(height: 20),
                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton(
                            onPressed: () async {
                              if (_formKey.currentState != null &&
                                  _formKey.currentState!.validate()) {
                                setState(() {
                                  isLoading = true;
                                });

                                // รอเวลา 3 วินาที
                                await Future.delayed(Duration(seconds: 3));

                                // ส่งข้อมูลไปยัง API
                                UserInterestData? result =
                                    await interestusercontroller
                                        .createInterestUser1(
                                  name: name ?? "",
                                  surname: surname ?? "",
                                  phone: _phoneController.text,
                                  idcard: idcard ?? "",
                                  titleReq: _selectedController ?? "",
                                  detail: _detailController.text,
                                );

                                setState(() {
                                  isLoading = false;
                                });

                                String resultMessage = '';
                                bool isSuccess = false;

                                if (result != null && result.data != null) {
                                  resultMessage = "บันทึกข้อมูลสำเร็จ";
                                  isSuccess = true;
                                } else {
                                  resultMessage =
                                      "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง";
                                }

                                // แสดง Dialog หลังจาก 3 วินาที
                                showDialog(
                                  context: context,
                                  builder: (context) {
                                    return AlertDialog(
                                      content: SizedBox(
                                        height: MyConstant.setMediaQueryWidth(
                                            context, 340),
                                        child: Column(
                                          mainAxisAlignment:
                                              MainAxisAlignment.center,
                                          children: [
                                            Image.asset(
                                              isSuccess
                                                  ? 'assets/image/success.png'
                                                  : 'assets/image/error.png',
                                              height: 50.h,
                                              fit: BoxFit.cover,
                                            ),
                                            SizedBox(height: 20.h),
                                            Text(
                                              isSuccess ? "สำเร็จ" : "ผิดพลาด",
                                              style: TextStyle(
                                                fontSize: 30.sp,
                                                color: isSuccess
                                                    ? Color(0xFF103533)
                                                    : Colors.red,
                                                fontWeight: FontWeight.bold,
                                              ),
                                            ),
                                            SizedBox(height: 10.h),
                                            Text(
                                              resultMessage,
                                              style: TextStyle(
                                                fontSize: 19.sp,
                                                color: Colors.grey.shade500,
                                                fontWeight: FontWeight.normal,
                                              ),
                                            ),
                                            SizedBox(height: 20.h),
                                            Center(
                                              child: TextButton(
                                                onPressed: () {
                                                  Navigator.of(context).pop();
                                                  if (isSuccess) {
                                                    Navigator.of(context)
                                                        .pop(); // กลับไปหน้าก่อนหน้า
                                                  }
                                                },
                                                child: Container(
                                                  decoration: BoxDecoration(
                                                    color: Color(0xFF103533),
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                            5),
                                                  ),
                                                  child: Padding(
                                                    padding:
                                                        const EdgeInsets.all(8),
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
                            },
                            style: ButtonStyle(
                              backgroundColor: MaterialStateProperty.all<Color>(
                                  const Color(0xFF103533)),
                              shape: MaterialStateProperty.all<
                                  RoundedRectangleBorder>(
                                RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(10),
                                ),
                              ),
                            ),
                            child: Padding(
                              padding: const EdgeInsets.all(5).h,
                              child: isLoading
                                  ? CircularProgressIndicator(
                                      color: Colors.white)
                                  : Text(
                                      'บันทึก',
                                      style: TextStyle(
                                        fontSize: MyConstant.setMediaQueryWidth(
                                            context, 25),
                                        fontWeight: FontWeight.w500,
                                        color: Colors.white,
                                      ),
                                    ),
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
      ),
    );
  }
}
