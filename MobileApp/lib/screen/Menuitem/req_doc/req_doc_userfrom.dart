import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:intl/intl.dart';
import 'package:loading_animation_widget/loading_animation_widget.dart';
import 'package:mobile_chaseapp/component/bottombar.dart';
import 'package:mobile_chaseapp/component/textfield.dart';
import 'package:mobile_chaseapp/config/app_info.dart';
import 'package:mobile_chaseapp/controller/getdate_server.dart';
import 'package:mobile_chaseapp/controller/getpayment_controller.dart';
import 'package:mobile_chaseapp/controller/getprofile_controller.dart';
import 'package:mobile_chaseapp/controller/update_controller.dart';
import 'package:mobile_chaseapp/controller/user_req_controller.dart';
import 'package:mobile_chaseapp/model/respon_dateserver.dart';
import 'package:mobile_chaseapp/model/respon_payment.dart';
import 'package:mobile_chaseapp/screen/Menuitem/req_doc/component/req_format.dart';
import 'package:mobile_chaseapp/utils/key_storage.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';
import 'package:mobile_chaseapp/utils/my_constant.dart';
import 'package:mobile_chaseapp/utils/responsive_width__context.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:snippet_coder_utils/FormHelper.dart';

class ReqDocFromUser extends StatefulWidget {
  const ReqDocFromUser({
    Key? key,
    this.documentChose,
    this.customerId,
    this.companyId,
    this.other,
    this.callcenter,
  }) : super(key: key);

  final String? documentChose;
  final String? customerId;
  final String? companyId;
  final String? other;
  final String? callcenter;

  @override
  State<ReqDocFromUser> createState() => _ReqDocFromUserState();
}

class _ReqDocFromUserState extends State<ReqDocFromUser> {
  final PaymentController paymentController = PaymentController();
  final UserReqController userReqController = UserReqController();
  final DateServerController dateController = DateServerController();
  final ProfileController profileController = ProfileController();
  final _updateController = UpdateController();
  bool loading = true;
  String? dateServer;

  Data? selectedPayment;
  String? currentValue = '';
  List<dynamic> monthlist = [];
  List<dynamic> defaultDate = mymonth;
  String? convertMonth = '';
  final formattedPayDate = DateFormatter.formatDate('20230831');

  //ในส่วนรูปแบบการส่ง
  final _formKey = GlobalKey<FormState>();
  String? errorTextaddress;
  String? errorTextEmail;
  String? chosesentRadio = 'แชทพนักงาน';
  List provin = PROVINCE;
  List district = [];
  List subdistrict = [];
  List postcode = [];
  String? currentProvin;
  String? currentDistrict;
  String? currentSubdistrict;
  String? currentPostcode;
  String? nameProvin;
  String? nameDistrict;
  String? nameSubdistrict;
  String? namePostcode;
  //store===========
  String? email;
  String? name;
  String? surname;
  String? idCard;
  //เชคการเลือกว่าเลือก ใบเสร็จอันไหน
  bool? isSelectedReceiptNo;
  // ค่าใบเสร็จที่เลือก
  String? dataReceiptNo;
  Future<void> fetchPaymentData() async {
    setState(() {
      loading = true;
    });
    try {
      final prefs = await SharedPreferences.getInstance();
      email = prefs.getString(KeyStorage.email);
      name = prefs.getString(KeyStorage.name);
      surname = prefs.getString(KeyStorage.surname);
      idCard = await SecureStorageService().getIdCard();
      await paymentController.fetchPaymentData();
      DateServer dateServer = await dateController.fetchDateServer();
      // ตรวจสอบค่าที่ได้จาก fetchDateServer()
// print('Date Server before setting: ${dateController.dateServer.data}');
      await profileController.fetchProfileData();
      setState(() {
        this.dateServer =
            dateServer.data.toString(); // ใช้ค่าจาก DateServer ที่ได้มา
// print('Date Server after setting: $dateServer');
        if (this.dateServer?.isNotEmpty ?? false) {
          generateMonthsList();
        }
      });
      //debugPrint('userPayment: ${userPayment!.toString()}');
    } catch (error) {
      //print('เกิดข้อผิดพลาดในการดึงข้อมูล: $error');
    } finally {
      if (mounted) {
        setState(() {
          loading = false;
        });
      }
    }
  }

  generateMonthsList() {
// print('now =>' + dateServer.toString());
    // _dateServer = '2025-03-04 22:41:36';
    final currentYear = int.parse(dateServer.toString().substring(0, 4));
    //currentValue = currentYear.toString() + dateServer.toString().substring(5, 7);
// print(currentValue!);
    for (int i = 0; i < 6; i++) {
      int newMonth = int.parse(dateServer.toString().substring(5, 7)) - i;
      // print('newMonth=>' + newMonth.toString());
      for (var m in defaultDate) {
        if (int.parse(m["id"].toString()) ==
            (newMonth <= 0 ? newMonth + 12 : newMonth)) {
// print('i==' + i.toString() + ' newmonth ' + newMonth.toString());
          String yyyymm;
          yyyymm = newMonth > 0
              ? currentYear.toString()
              : (currentYear - 1).toString();
          yyyymm = yyyymm +
              ('0${m["id"]}').substring(
                  ('0${m["id"]}').length - 2, ('0${m["id"]}').length);
          monthlist.add({
            "id": yyyymm,
            "name":
                '${m["name"].toString()} ${newMonth > 0 ? currentYear.toString() : currentYear - 1}'
          });
        }
      }
    }
  }

  @override
  void initState() {
    super.initState();
    fetchPaymentData();
  }

  List<Data> filteredReceiptPayments() {
    final selectedMonth = currentValue;
    if (selectedMonth == null || selectedMonth.isEmpty) {
      return [];
    }

    return (paymentController.userPayment.data ?? [])
        .where(
          (element) =>
              element.customerId?.trim() == widget.customerId?.trim() &&
              paymentYearMonth(element.payDate) == selectedMonth &&
              element.receiptNo != 'ยังไม่พบข้อมูล',
        )
        .toList();
  }

  String? paymentYearMonth(String? payDate) {
    if (payDate == null || payDate.isEmpty) {
      return null;
    }

    if (payDate.length >= 6 && RegExp(r'^\d{6}').hasMatch(payDate)) {
      return payDate.substring(0, 6);
    }

    final parsedDate = DateTime.tryParse(payDate);
    if (parsedDate == null) {
      return null;
    }

    return '${parsedDate.year}${parsedDate.month.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    double width = MediaQuery.of(context).size.width;
    final thaiBahtFormat = NumberFormat.currency(locale: 'th_TH', symbol: '');

    return MediaQuery.withClampedTextScaling(
      minScaleFactor: 1,
      maxScaleFactor: 1,
      child: Scaffold(
        backgroundColor: Colors.white,
        body: loading
            ? Container(
                color: Colors.grey[100],
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Center(
                      child: SizedBox(
                        width: 35.w,
                        height: 30.h,
                        child: CircularProgressIndicator(
                          color: Colors.teal.shade800,
                        ),
                      ),
                    ),
                  ],
                ),
              )
            : Stack(
                children: [
                  Column(
                    children: [
                      Container(
                        width: width,
                        height: 300.h + kToolbarHeight,
                        decoration: const BoxDecoration(
                          color: Colors.white,
                          image: DecorationImage(
                            image: AssetImage('assets/image/bg.png'),
                            fit: BoxFit.cover,
                            alignment: Alignment.topRight,
                          ),
                        ),
                        child: Column(
                          children: [
                            SizedBox(
                              height: 60.h,
                            ),
                            Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 20,
                              ),
                              child: Row(
                                children: [
                                  Container(
                                    decoration: BoxDecoration(
                                      borderRadius: BorderRadius.circular(15),
                                      color: Colors.black.withOpacity(.1),
                                    ),
                                    child: IconButton(
                                      icon: Icon(
                                        Icons.arrow_back_ios_new_outlined,
                                        size: MyConstant.setMediaQueryWidth(
                                            context, 25),
                                        color: Colors.white,
                                      ),
                                      onPressed: () {
                                        Navigator.pop(context);
                                      },
                                    ),
                                  ),
                                  SizedBox(
                                    width: 25.w,
                                  ),
                                  Text(
                                    'รายการขอเอกสาร',
                                    style: TextStyle(
                                      fontSize: MyConstant.setMediaQueryWidth(
                                          context, 30),
                                      fontWeight: FontWeight.w500,
                                      color: Colors.white,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  Container(
                    width: width,
                    margin: const EdgeInsets.only(top: kToolbarHeight + 75).h,
                    padding: EdgeInsets.symmetric(horizontal: 15.w),
                    decoration: const BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.only(
                        topLeft: Radius.circular(25),
                        topRight: Radius.circular(25),
                      ),
                    ),
                    child: SingleChildScrollView(
                      child: Column(
                        children: [
                          SizedBox(
                            height: 5.h,
                          ),
                          SizedBox(
                            width: double.infinity,
                            child: Padding(
                              padding: EdgeInsets.symmetric(
                                vertical: 10.h,
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Text(
                                        'เลขที่สัญญา : ',
                                        style: TextStyle(
                                          color: Colors.grey.shade500,
                                          fontSize: 18.sp,
                                          fontWeight: FontWeight.w400,
                                          height: 1.51,
                                        ),
                                      ),
                                      SizedBox(
                                        width: 15.w,
                                      ),
                                      Text(
                                        '${widget.customerId}',
                                        style: TextStyle(
                                          fontSize: 19.sp,
                                          fontWeight: FontWeight.w500,
                                          height: 1.51,
                                        ),
                                      ),
                                    ],
                                  ),

                                  Row(
                                    children: [
                                      Text(
                                        'หัวข้อเอกสาร : ',
                                        style: TextStyle(
                                          color: Colors.grey.shade500,
                                          fontSize: 18.sp,
                                          fontWeight: FontWeight.w400,
                                          height: 1.51,
                                        ),
                                      ),
                                      SizedBox(
                                        width: 15.w,
                                      ),
                                      Text(
                                        '${widget.documentChose}',
                                        style: TextStyle(
                                          fontSize: 19.sp,
                                          fontWeight: FontWeight.w500,
                                          height: 1.51,
                                        ),
                                      ),
                                    ],
                                  ),
                                  SizedBox(
                                    height: 3.h,
                                  ),
                                  //รอส่ง other เข้ามา

                                  //ในส่วนการ ส่งค่ามาว่า user เลือก อะไรมา

                                  //ในส่วนการ ส่งค่ามาว่า user เลือก อะไรมา
                                  // SizedBox(
                                  //   height: 10.h,
                                  // ),
                                  Row(
                                    children: [
                                      Text(
                                        'ช่องทางการส่งเอกสาร',
                                        style: TextStyle(
                                          fontSize: 19.sp,
                                          fontWeight: FontWeight.w500,
                                          height: 1.51,
                                          color: Color(0xFF5C5C5C),
                                        ),
                                      ),
                                    ],
                                  ),
                                  // Text(
                                  //   'รายการขอเอกสารจะมีระยะเวลาจัดส่งภายใน 7 วันทำการ',
                                  //   style: TextStyle(
                                  //     color: Colors.grey.shade600,
                                  //     fontSize: 18.sp,
                                  //   ),
                                  // ),
                                  // Text(
                                  //   'หากมีข้อสงสัย ติดต่อ Callcenter : ${widget.callcenter}',
                                  //   style: TextStyle(
                                  //     color: Colors.grey.shade600,
                                  //     fontSize: 18.sp,
                                  //   ),
                                  // ),

                                  // Row(
                                  //   children: [
                                  //     Text(
                                  //       'หากมีข้อสงสัย Callcenter',
                                  //       style: TextStyle(
                                  //         color: Colors.grey.shade600,
                                  //         fontSize: 18.sp,
                                  //       ),
                                  //     ),
                                  //     SizedBox(
                                  //       width: 5.w,
                                  //     ),
                                  //     Image.asset(
                                  //       'assets/image/phonecall.png',
                                  //       height: 18.h,
                                  //     ),
                                  //     SizedBox(
                                  //       width: 5.w,
                                  //     ),
                                  //     Text(
                                  //       '${widget.callcenter}' ?? '02-826-5377',
                                  //       style: TextStyle(
                                  //         fontSize: 18.sp,
                                  //         fontWeight: FontWeight.normal,
                                  //       ),
                                  //     ),
                                  //   ],
                                  // ),
                                  // SizedBox(
                                  //   height: 5.h,
                                  // ),
                                  // Row(
                                  //   children: [
                                  //     Image.asset(
                                  //       'assets/image/line.png',
                                  //       height: 20.h,
                                  //     ),
                                  //     SizedBox(
                                  //       width: 10.w,
                                  //     ),
                                  //     // เจอแล้วตรงนี้
                                  //     Text(
                                  //       '@CFAM',
                                  //       style: TextStyle(
                                  //         fontSize: 18.sp,
                                  //         fontWeight: FontWeight.normal,
                                  //       ),
                                  //     ),
                                  //   ],
                                  // ),

                                  // SizedBox(
                                  //   height: 10.h,
                                  // ),
                                  Column(
                                    children: [
                                      Card(
                                        child: RadioListTile(
                                          title: Row(
                                            children: [
                                              Container(
                                                margin: EdgeInsets.only(
                                                  left: 5,
                                                ),
                                                child: Image.asset(
                                                  'assets/image/live-chat.png',
                                                  height: 25.h,
                                                ),
                                              ),
                                              SizedBox(
                                                width: 10.w,
                                              ),
                                              Text(
                                                'แชทกับเจ้าหน้าที่',
                                                style: TextStyle(
                                                  fontSize: 19.sp,
                                                ),
                                              ),
                                            ],
                                          ),
                                          value: 'แชทพนักงาน',
                                          groupValue: chosesentRadio,
                                          onChanged: (value) {
                                            setState(() {
                                              chosesentRadio = value.toString();
                                            });
                                          },
                                          activeColor: Colors.teal.shade700,
                                        ),
                                      ),

                                      Card(
                                        child: RadioListTile(
                                          title: Row(
                                            children: [
                                              Container(
                                                margin: EdgeInsets.only(
                                                  left: 5,
                                                ),
                                                child: Image.asset(
                                                  'assets/image/line1.png',
                                                  height: 25.h,
                                                ),
                                              ),
                                              SizedBox(
                                                width: 10.w,
                                              ),
                                              Text(
                                                'Line official',
                                                style: TextStyle(
                                                  fontSize: 19.sp,
                                                ),
                                              ),
                                            ],
                                          ),
                                          value: 'ส่งแบบไลน์',
                                          groupValue: chosesentRadio,
                                          onChanged: (value) {
                                            setState(() {
                                              chosesentRadio = value.toString();
                                            });
                                          },
                                          activeColor: Colors.teal.shade700,
                                        ),
                                      ),

                                      Card(
                                        child: RadioListTile(
                                          title: Row(
                                            children: [
                                              Container(
                                                child: Image.asset(
                                                  'assets/image/mail_req1.png',
                                                  height: 30.h,
                                                ),
                                              ),
                                              SizedBox(
                                                width: 8.w,
                                              ),
                                              // เจอแล้วตรงนี้
                                              Column(
                                                crossAxisAlignment:
                                                    CrossAxisAlignment.start,
                                                children: [
                                                  Text(
                                                    profileController.userModel
                                                            .user?.email ??
                                                        '',
                                                    style: TextStyle(
                                                      fontSize: 18.sp,
                                                      fontWeight:
                                                          FontWeight.normal,
                                                      overflow:
                                                          TextOverflow.ellipsis,
                                                    ),
                                                  ),
                                                  // Text(
                                                  //   'บริษัทจะส่งเอกสารไปยัง email 1-2 วันทำการ',
                                                  //   style: TextStyle(
                                                  //     fontSize: 12.sp,
                                                  //     color: Colors.red,
                                                  //   ),
                                                  // ),
                                                ],
                                              ),
                                            ],
                                          ),
                                          value: 'ส่งแบบอีเมล',
                                          groupValue: chosesentRadio,
                                          onChanged: (value) {
                                            setState(() {
                                              chosesentRadio = value.toString();
                                              // provin = PROVINCE;
                                              // district = [];
                                              // subdistrict = [];
                                              // postcode = [];
                                              // currentProvin = '';
                                              // currentDistrict = '';
                                              // currentSubdistrict = '';
                                              // currentPostcode = '';
                                            });
                                          },
                                          activeColor: Colors.teal.shade700,
                                        ),
                                      ),
                                      (profileController
                                                      .userModel.user?.email ==
                                                  null ||
                                              profileController.userModel.user!
                                                  .email!.isEmpty ||
                                              profileController
                                                      .userModel.user!.email ==
                                                  'ไม่พบอีเมล')
                                          ? Column(
                                              children: [
                                                Padding(
                                                  padding: EdgeInsets.symmetric(
                                                      vertical: 5.h),
                                                  child: Form(
                                                    key: _formKey,
                                                    child: textField(
                                                      'กรุณาระบุอีเมลของท่าน',
                                                      controller: userReqController
                                                          .sentEmailuserController,
                                                      hintStyle: TextStyle(
                                                        fontSize:
                                                            ResponsiveWidthContext
                                                                    .isTablet(
                                                                        context)
                                                                ? MyConstant
                                                                    .setMediaQueryWidth(
                                                                        context,
                                                                        23)
                                                                : null,
                                                        color: Colors
                                                            .grey.shade500,
                                                        fontWeight:
                                                            FontWeight.w400,
                                                      ),
                                                      fillColor: Colors.white,
                                                      fontSize: MyConstant
                                                          .setMediaQueryWidth(
                                                              context, 20),
                                                      autoFocus: false,
                                                      contentPadding:
                                                          const EdgeInsets.all(
                                                              10),
                                                      errorText: errorTextEmail,
                                                      onChanged: (value) {
                                                        value.isEmpty ||
                                                                value.length < 3
                                                            ? errorTextEmail =
                                                                'กรุณากรอกอีเมลให้ถูกต้อง'
                                                            : errorTextEmail =
                                                                null;
                                                        setState(() {});
                                                      },
                                                    ),
                                                  ),
                                                ),
                                              ],
                                            )
                                          : const SizedBox(),

                                      // if (chosesentRadio == 'ส่งแบบที่อยู่อาศัย')
                                      //   //ถ้ามีข้อมูล ที่อยู่แล้วไม่ต้องกรอก ฟอร์มใหม่
                                      //   profileController.userModel.user
                                      //               ?.sentAddressuser !=
                                      //           null
                                      //       ? Card(
                                      //           child: Padding(
                                      //             padding: const EdgeInsets.only(
                                      //               left: 15,
                                      //               right: 10,
                                      //               top: 10,
                                      //               bottom: 10,
                                      //             ).h,
                                      //             child: Column(
                                      //               children: [
                                      //                 Row(
                                      //                   children: [
                                      //                     Text(
                                      //                       profileController
                                      //                               .userModel
                                      //                               .user
                                      //                               ?.sentAddressuser ??
                                      //                           'ไม่พบข้อมูลที่อยู่',
                                      //                       style: TextStyle(
                                      //                         fontSize: 18.sp,
                                      //                         fontWeight:
                                      //                             FontWeight.normal,
                                      //                       ),
                                      //                     ),
                                      //                   ],
                                      //                 ),
                                      //                 Row(
                                      //                   children: [
                                      //                     Text(
                                      //                       'เขต : ',
                                      //                       style: TextStyle(
                                      //                         fontSize: 18.sp,
                                      //                         fontWeight:
                                      //                             FontWeight.normal,
                                      //                       ),
                                      //                     ),
                                      //                     Text(
                                      //                       profileController
                                      //                               .userModel
                                      //                               .user
                                      //                               ?.subdistrict ??
                                      //                           'ยังไม่พบข้อมูลเขต',
                                      //                       style: TextStyle(
                                      //                         fontSize: 18.sp,
                                      //                         fontWeight:
                                      //                             FontWeight.normal,
                                      //                       ),
                                      //                     ),
                                      //                     SizedBox(
                                      //                       width: 10.w,
                                      //                     ),
                                      //                     Text(
                                      //                       'แขวง : ',
                                      //                       style: TextStyle(
                                      //                         fontSize: 18.sp,
                                      //                         fontWeight:
                                      //                             FontWeight.normal,
                                      //                       ),
                                      //                     ),
                                      //                     Text(
                                      //                       profileController
                                      //                               .userModel
                                      //                               .user
                                      //                               ?.district ??
                                      //                           'ยังไม่พบข้อมูลแขวง',
                                      //                       style: TextStyle(
                                      //                         fontSize: 18.sp,
                                      //                         fontWeight:
                                      //                             FontWeight.normal,
                                      //                       ),
                                      //                     ),
                                      //                   ],
                                      //                 ),
                                      //                 Row(
                                      //                   children: [
                                      //                     Text(
                                      //                       'จังหวัด : ',
                                      //                       style: TextStyle(
                                      //                         fontSize: 18.sp,
                                      //                         fontWeight:
                                      //                             FontWeight.normal,
                                      //                       ),
                                      //                     ),
                                      //                     Text(
                                      //                       profileController
                                      //                               .userModel
                                      //                               .user
                                      //                               ?.provin ??
                                      //                           'ยังไม่พบข้อมูลจังหวัด',
                                      //                       style: TextStyle(
                                      //                         fontSize: 18.sp,
                                      //                         fontWeight:
                                      //                             FontWeight.normal,
                                      //                       ),
                                      //                     ),
                                      //                     SizedBox(
                                      //                       width: 10.w,
                                      //                     ),
                                      //                     Text(
                                      //                       profileController
                                      //                               .userModel
                                      //                               .user
                                      //                               ?.postcode ??
                                      //                           'ยังไม่พบข้อมูลรหัสไปรษณีย์',
                                      //                       style: TextStyle(
                                      //                         fontSize: 18.sp,
                                      //                         fontWeight:
                                      //                             FontWeight.normal,
                                      //                       ),
                                      //                     ),
                                      //                   ],
                                      //                 ),
                                      //               ],
                                      //             ),
                                      //           ),
                                      //         )
                                      //       // userReqController
                                      //       : Form(
                                      //           key: _formKey,
                                      //           child: Column(
                                      //             children: [
                                      //               textField(
                                      //                 'บ้านเลขที่ / ซอย / หมู่ / ถนน',
                                      //                 controller: userReqController
                                      //                     .sentAddressuserController,
                                      //                 hintStyle: TextStyle(
                                      //                   fontSize: ResponsiveWidthContext
                                      //                           .isTablet(context)
                                      //                       ? MyConstant
                                      //                           .setMediaQueryWidth(
                                      //                               context, 28)
                                      //                       : null,
                                      //                   color: Colors.grey.shade500,
                                      //                   fontWeight: FontWeight.w400,
                                      //                 ),
                                      //                 fillColor: Colors.white,
                                      //                 fontSize: MyConstant
                                      //                     .setMediaQueryWidth(
                                      //                         context, 23),
                                      //                 autoFocus: false,
                                      //                 contentPadding:
                                      //                     const EdgeInsets.all(10),
                                      //                 errorText: errorTextaddress,
                                      //                 onChanged: (value) {
                                      //                   value.isEmpty ||
                                      //                           value.length < 5
                                      //                       ? errorTextaddress =
                                      //                           'กรุณากรอกที่อยู่ให้ครบถ้วน'
                                      //                       : errorTextaddress = null;
                                      //                   setState(() {});
                                      //                 },
                                      //               ),
                                      //               SizedBox(
                                      //                 height: 10.h,
                                      //               ),
                                      //               selectPovinType(),
                                      //               SizedBox(
                                      //                 height: 10.h,
                                      //               ),
                                      //               selectDistrict(),
                                      //               SizedBox(
                                      //                 height: 10.h,
                                      //               ),
                                      //               selectSubdistrict(),
                                      //               SizedBox(
                                      //                 height: 10.h,
                                      //               ),
                                      //               selectPostcode(),
                                      //             ],
                                      //           ),
                                      //         ),
                                      // Text(
                                      //   'กรณีต้องการข้อมูลผ่าน line สามารถ Add เพื่อนผ่าน Line@',
                                      //   style: TextStyle(
                                      //     fontSize: 22,
                                      //   ),
                                      // ),
                                      SizedBox(
                                        height: 10.h,
                                      ),
                                      chosesentRadio == 'ส่งแบบไลน์'
                                          ? Row(
                                              children: [
                                                Flexible(
                                                  child: Text.rich(
                                                    TextSpan(
                                                      text:
                                                          'กรุณาเพิ่มเพื่อนผ่าน Line: ',
                                                      style: TextStyle(
                                                        fontSize: 16.sp,
                                                      ),
                                                      children: [
                                                        TextSpan(
                                                          text: widget
                                                                  .companyId ??
                                                              '',
                                                          style: TextStyle(
                                                            fontSize: 18.sp,
                                                            fontWeight:
                                                                FontWeight.bold,
                                                            color: Colors
                                                                .teal.shade700,
                                                          ),
                                                        ),
                                                        const TextSpan(
                                                          text:
                                                              ' เพื่อดำเนินการขอเอกสารที่ท่านต้องการ ขอบคุณค่ะ/ครับ',
                                                        ),
                                                      ],
                                                    ),
                                                    maxLines: 2,
                                                    overflow:
                                                        TextOverflow.ellipsis,
                                                  ),
                                                ),
                                              ],
                                            )
                                          : chosesentRadio == 'ส่งแบบอีเมล'
                                              ? Column(
                                                  children: [
                                                    Row(
                                                      children: [
                                                        Text(
                                                          'รายการขอเอกสารจะมีระยะเวลาจัดส่งภายใน 7 วันทำการ',
                                                          style: TextStyle(
                                                            color: Colors
                                                                .grey.shade600,
                                                            fontSize: 16.sp,
                                                          ),
                                                        ),
                                                      ],
                                                    ),
                                                    Row(
                                                      children: [
                                                        Text(
                                                          'หากมีข้อสงสัย ติดต่อ Callcenter : ${widget.callcenter}',
                                                          style: TextStyle(
                                                            color: Colors
                                                                .grey.shade600,
                                                            fontSize: 16.sp,
                                                          ),
                                                        ),
                                                      ],
                                                    ),
                                                    //ในส่วนนี้ถ้าเลือกอีเมลก่อนค่อยเอามาโช
                                                    widget.documentChose ==
                                                            'ใบเสร็จรับเงิน'
                                                        ? Column(
                                                            children: [
                                                              Row(
                                                                children: [
                                                                  Text(
                                                                    'กรุณาเลือกใบเสร็จย้อนหลัง 6 เดือน',
                                                                    style:
                                                                        TextStyle(
                                                                      color: Color(
                                                                          0xFF5C5C5C),
                                                                      fontSize:
                                                                          19.sp,
                                                                      fontWeight:
                                                                          FontWeight
                                                                              .w400,
                                                                      height:
                                                                          1.51,
                                                                    ),
                                                                  ),
                                                                ],
                                                              ),

                                                              SizedBox(
                                                                height: 5.h,
                                                              ),
                                                              selectTypemonth(),
                                                              SizedBox(
                                                                height: 10.h,
                                                              ),

                                                              //card ด้านล่างทั้งหมด
                                                              () {
                                                                final userPayment =
                                                                    filteredReceiptPayments();
                                                                return userPayment
                                                                            .isEmpty &&
                                                                        currentValue !=
                                                                            ''
                                                                    ? Column(
                                                                        children: [
                                                                          Row(
                                                                            children: [
                                                                              Text(
                                                                                'ไม่พบข้อมูลการชำระเงินภายในเดือนนี้',
                                                                                style: TextStyle(
                                                                                  color: Colors.red.shade500,
                                                                                  fontSize: 18.sp,
                                                                                  fontWeight: FontWeight.w400,
                                                                                  height: 1.51,
                                                                                ),
                                                                              ),
                                                                            ],
                                                                          ),
                                                                        ],
                                                                      )
                                                                    : Column(
                                                                        children: userPayment
                                                                            .map(
                                                                              (payment) => (currentValue != convertMonth)
                                                                                  ? Column(
                                                                                      children: [
                                                                                        Card(
                                                                                          clipBehavior: Clip.antiAlias,
                                                                                          shape: RoundedRectangleBorder(
                                                                                            borderRadius: BorderRadius.circular(5),
                                                                                          ),
                                                                                          elevation: 2,
                                                                                          color: Colors.white,
                                                                                          child: RadioListTile(
                                                                                            title: Text(
                                                                                              DateFormatter.formatDate(payment.payDate),
                                                                                              style: TextStyle(
                                                                                                fontSize: 19.sp,
                                                                                                fontWeight: FontWeight.normal,
                                                                                              ),
                                                                                            ),
                                                                                            //title: Text(payment.payDate!,sty),
                                                                                            value: payment,
                                                                                            groupValue: selectedPayment,
                                                                                            onChanged: (value) {
                                                                                              setState(() {
                                                                                                selectedPayment = value;
                                                                                                dataReceiptNo = payment.receiptNo?.trim();
                                                                                                isSelectedReceiptNo = true;
                                                                                              });
                                                                                            },
                                                                                            activeColor: Colors.teal.shade700,
                                                                                            subtitle: Row(
                                                                                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                                                                              children: [
                                                                                                Text(
                                                                                                  'ยอดที่ชำระแล้ว',
                                                                                                  style: TextStyle(
                                                                                                    fontWeight: FontWeight.normal,
                                                                                                    fontSize: 19.sp,
                                                                                                    color: Colors.grey.shade700,
                                                                                                  ),
                                                                                                ),
                                                                                                Row(
                                                                                                  children: [
                                                                                                    Text(
                                                                                                      thaiBahtFormat.format(payment.payAmount),
                                                                                                      style: TextStyle(
                                                                                                        fontWeight: FontWeight.normal,
                                                                                                        fontSize: 19.sp,
                                                                                                        color: Colors.grey.shade700,
                                                                                                      ),
                                                                                                    ),
                                                                                                    SizedBox(
                                                                                                      width: 10.w,
                                                                                                    ),
                                                                                                    Text(
                                                                                                      'บาท',
                                                                                                      style: TextStyle(
                                                                                                        fontWeight: FontWeight.normal,
                                                                                                        fontSize: 19.sp,
                                                                                                        color: Colors.grey.shade700,
                                                                                                      ),
                                                                                                    )
                                                                                                  ],
                                                                                                )

                                                                                                //ค่านี้คือเดือน ค่ามันคือเลขที่สัญญา filชื่อ receiptNo  ในบอกที่หน้าจอ  ค่านี้อยู่ไหน
                                                                                                // Text(payment.receiptNo.toString()) //R000000001
                                                                                              ],
                                                                                            ),
                                                                                          ),
                                                                                        ),
                                                                                      ],
                                                                                    )
                                                                                  : const SizedBox(),
                                                                            )
                                                                            .toList(), //พิ่ม .toList()
                                                                      );
                                                              }(),
                                                              //card ด้านล่างทั้งหมด
                                                              // (isSelectedReceiptNo ?? true) != true
                                                              //     ? Row(
                                                              //         children: [
                                                              //           Text(
                                                              //             'กรุณาเลือกใบเสร็จที่ต้องการ',
                                                              //             style: TextStyle(
                                                              //                 color: Colors.red,
                                                              //                 fontSize: 19.sp),
                                                              //           ),
                                                              //         ],
                                                              //       )
                                                              //     : const SizedBox(),
                                                              isSelectedReceiptNo ==
                                                                      false
                                                                  ? Row(
                                                                      children: [
                                                                        Text(
                                                                          'กรุณาเลือกใบเสร็จที่ต้องการ',
                                                                          style:
                                                                              TextStyle(
                                                                            color:
                                                                                Colors.red,
                                                                            fontSize:
                                                                                19.sp,
                                                                          ),
                                                                        ),
                                                                      ],
                                                                    )
                                                                  : const SizedBox(),
                                                            ],
                                                          )
                                                        : widget.documentChose ==
                                                                'หนังสือปิดบัญชี'
                                                            ? const SizedBox
                                                                .shrink()
                                                            : SizedBox(
                                                                width: width,
                                                                child: Card(
                                                                  child:
                                                                      Padding(
                                                                    padding:
                                                                        const EdgeInsets
                                                                            .all(
                                                                            8.0),
                                                                    child: Text(
                                                                      widget.other ??
                                                                          'wait',
                                                                      style:
                                                                          TextStyle(
                                                                        fontSize:
                                                                            20.sp,
                                                                        fontWeight:
                                                                            FontWeight.w500,
                                                                        height:
                                                                            1.51,
                                                                      ),
                                                                    ),
                                                                  ),
                                                                ),
                                                              ),
                                                    SizedBox(
                                                      height: 10.h,
                                                    ),
                                                    ElevatedButton(
                                                      onPressed: () async {
                                                        if (widget
                                                                .documentChose ==
                                                            'ใบเสร็จรับเงิน') {
                                                          if (dataReceiptNo !=
                                                              null) {
                                                            setState(() {
                                                              isSelectedReceiptNo =
                                                                  true;
                                                            });

                                                            // print('ส่งใบเสร็จรับเงินแบบมีข้อมูลแล้ว: $chosesentRadio');
                                                            if (chosesentRadio ==
                                                                'ส่งแบบอีเมล') {
                                                              if (email ==
                                                                  'ไม่พบอีเมล') {
                                                                if (userReqController
                                                                    .sentEmailuserController
                                                                    .text
                                                                    .isEmpty) {
                                                                  setState(() {
                                                                    errorTextEmail =
                                                                        'กรุณากรอกอีเมลให้ถูกต้อง';
                                                                  });
                                                                  return;
                                                                }

                                                                String
                                                                    emailToUpdate =
                                                                    userReqController
                                                                        .sentEmailuserController
                                                                        .text;

                                                                if (emailToUpdate
                                                                    .isNotEmpty) {
                                                                  await _updateController
                                                                      .fetchUpdateProfile(
                                                                    email:
                                                                        emailToUpdate,
                                                                  );
                                                                  final prefs =
                                                                      await SharedPreferences
                                                                          .getInstance();
                                                                  prefs.setString(
                                                                      KeyStorage
                                                                          .email,
                                                                      emailToUpdate);
                                                                }
                                                                String result =
                                                                    await userReqController
                                                                        .fetchUserReq(
                                                                  name: name
                                                                      .toString(),
                                                                  surname: surname
                                                                      .toString(),
                                                                  idCard: idCard
                                                                      .toString(),
                                                                  noContract: widget
                                                                      .customerId!,
                                                                  listReq: widget
                                                                      .documentChose!,
                                                                  receiveNo:
                                                                      dataReceiptNo!,
                                                                  sentEmailuser:
                                                                      emailToUpdate,
                                                                );
                                                                if (result
                                                                    .isNotEmpty) {
                                                                  // ignore: use_build_context_synchronously
                                                                  ScaffoldMessenger.of(
                                                                          context)
                                                                      .showSnackBar(
                                                                    SnackBar(
                                                                      content: Text(
                                                                          result),
                                                                    ),
                                                                  );
                                                                  return;
                                                                }
                                                              } else {
                                                                String result =
                                                                    await userReqController
                                                                        .fetchUserReq(
                                                                  name: name
                                                                      .toString(),
                                                                  surname: surname
                                                                      .toString(),
                                                                  idCard: idCard
                                                                      .toString(),
                                                                  noContract: widget
                                                                      .customerId!,
                                                                  listReq: widget
                                                                      .documentChose!,
                                                                  receiveNo:
                                                                      dataReceiptNo!,
                                                                  sentEmailuser:
                                                                      email,
                                                                );
                                                                if (result
                                                                    .isNotEmpty) {
                                                                  // ignore: use_build_context_synchronously
                                                                  ScaffoldMessenger.of(
                                                                          context)
                                                                      .showSnackBar(
                                                                    SnackBar(
                                                                      content: Text(
                                                                          result),
                                                                    ),
                                                                  );
                                                                  return;
                                                                }
                                                              }
                                                            }

                                                            //โหลดก่อนจะไปหน้าต่อไป
                                                            // ignore: use_build_context_synchronously
                                                            showDialog(
                                                              barrierDismissible:
                                                                  false,
                                                              context: context,
                                                              builder:
                                                                  (BuildContext
                                                                      context) {
                                                                return Center(
                                                                  child: LoadingAnimationWidget
                                                                      .twistingDots(
                                                                    leftDotColor:
                                                                        Color.fromARGB(
                                                                            255,
                                                                            241,
                                                                            162,
                                                                            3),
                                                                    rightDotColor:
                                                                        Color.fromARGB(
                                                                            255,
                                                                            227,
                                                                            11,
                                                                            11),
                                                                    size: 60,
                                                                  ),
                                                                );
                                                              },
                                                            );
                                                            await Future.delayed(
                                                                const Duration(
                                                                    seconds:
                                                                        3));
                                                            // ignore: use_build_context_synchronously
                                                            Navigator.pop(
                                                                context);
                                                            //โหลดก่อนจะไปหน้าต่อไป

                                                            // ignore: use_build_context_synchronously
                                                            showDialog(
                                                              context: context,
                                                              builder:
                                                                  (context) {
                                                                return AlertDialog(
                                                                  content:
                                                                      SizedBox(
                                                                    height: MyConstant
                                                                        .setMediaQueryWidth(
                                                                            context,
                                                                            400),
                                                                    child:
                                                                        Column(
                                                                      mainAxisAlignment:
                                                                          MainAxisAlignment
                                                                              .center,
                                                                      children: [
                                                                        Image
                                                                            .asset(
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
                                                                            color:
                                                                                Color(0xFF103533),
                                                                            fontWeight:
                                                                                FontWeight.bold,
                                                                          ),
                                                                        ),
                                                                        SizedBox(
                                                                          height:
                                                                              10.h,
                                                                        ),
                                                                        Text(
                                                                          "รายการขอเอกสารสำเร็จ",
                                                                          style:
                                                                              TextStyle(
                                                                            fontSize:
                                                                                19.sp,
                                                                            color:
                                                                                Colors.grey.shade500,
                                                                            fontWeight:
                                                                                FontWeight.normal,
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
                                                                              Navigator.pushReplacement(
                                                                                context,
                                                                                MaterialPageRoute(
                                                                                  builder: (context) => const Bottombar(),
                                                                                ),
                                                                              );
                                                                            },
                                                                            child:
                                                                                Container(
                                                                              decoration: BoxDecoration(
                                                                                color: Color(0xFF103533),
                                                                                borderRadius: BorderRadius.circular(5),
                                                                              ),
                                                                              child: Padding(
                                                                                padding: const EdgeInsets.all(8),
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
                                                                  // actions: [
                                                                  //   Navigator.of(context).pop();
                                                                  // ],
                                                                );
                                                              },
                                                            );
                                                          } else {
                                                            setState(() {
                                                              isSelectedReceiptNo =
                                                                  false;
                                                            });
                                                          }
                                                        } else {
                                                          // print('อันนี้ส่วนไม่ได้เลือกใบเสร็จ: $chosesentRadio');
                                                          if (chosesentRadio ==
                                                              'ส่งแบบอีเมล') {
                                                            if (email ==
                                                                'ไม่พบอีเมล') {
                                                              if (userReqController
                                                                  .sentEmailuserController
                                                                  .text
                                                                  .isEmpty) {
                                                                setState(() {
                                                                  errorTextEmail =
                                                                      'กรุณากรอกอีเมลให้ถูกต้อง';
                                                                });
                                                                return;
                                                              }
                                                              String
                                                                  emailToUpdate =
                                                                  userReqController
                                                                      .sentEmailuserController
                                                                      .text;

                                                              if (emailToUpdate
                                                                  .isNotEmpty) {
                                                                await _updateController
                                                                    .fetchUpdateProfile(
                                                                  email:
                                                                      emailToUpdate,
                                                                );
                                                                final prefs =
                                                                    await SharedPreferences
                                                                        .getInstance();
                                                                prefs.setString(
                                                                    KeyStorage
                                                                        .email,
                                                                    emailToUpdate);
                                                              }
                                                              String result =
                                                                  await userReqController
                                                                      .fetchUserReq(
                                                                name: name
                                                                    .toString(),
                                                                surname: surname
                                                                    .toString(),
                                                                idCard: idCard
                                                                    .toString(),
                                                                noContract: widget
                                                                    .customerId!,
                                                                listReq: widget
                                                                    .documentChose!,
                                                                other: widget
                                                                        .other ??
                                                                    '',
                                                                receiveNo:
                                                                    dataReceiptNo ??
                                                                        '',
                                                                sentEmailuser:
                                                                    emailToUpdate,
                                                              );
                                                              if (result
                                                                  .isNotEmpty) {
                                                                // ignore: use_build_context_synchronously
                                                                ScaffoldMessenger.of(
                                                                        context)
                                                                    .showSnackBar(
                                                                  SnackBar(
                                                                    content: Text(
                                                                        result),
                                                                  ),
                                                                );
                                                                return;
                                                              }
                                                            } else {
                                                              String result =
                                                                  await userReqController
                                                                      .fetchUserReq(
                                                                name: name
                                                                    .toString(),
                                                                surname: surname
                                                                    .toString(),
                                                                idCard: idCard
                                                                    .toString(),
                                                                noContract: widget
                                                                    .customerId!,
                                                                listReq: widget
                                                                    .documentChose!,
                                                                other: widget
                                                                        .other ??
                                                                    '',
                                                                receiveNo:
                                                                    dataReceiptNo ??
                                                                        '',
                                                                sentEmailuser:
                                                                    email,
                                                              );
                                                              if (result
                                                                  .isNotEmpty) {
                                                                // ignore: use_build_context_synchronously
                                                                ScaffoldMessenger.of(
                                                                        context)
                                                                    .showSnackBar(
                                                                  SnackBar(
                                                                    content: Text(
                                                                        result),
                                                                  ),
                                                                );
                                                                return;
                                                              }
                                                            }
                                                            //โหลดก่อนจะไปหน้าต่อไป
                                                            // ignore: use_build_context_synchronously
                                                            showDialog(
                                                              barrierDismissible:
                                                                  false,
                                                              context: context,
                                                              builder:
                                                                  (BuildContext
                                                                      context) {
                                                                return Center(
                                                                  child: LoadingAnimationWidget
                                                                      .twistingDots(
                                                                    leftDotColor:
                                                                        Color.fromARGB(
                                                                            255,
                                                                            241,
                                                                            162,
                                                                            3),
                                                                    rightDotColor:
                                                                        Color.fromARGB(
                                                                            255,
                                                                            227,
                                                                            11,
                                                                            11),
                                                                    size: 60,
                                                                  ),
                                                                );
                                                              },
                                                            );
                                                            await Future.delayed(
                                                                const Duration(
                                                                    seconds:
                                                                        3));
                                                            // ignore: use_build_context_synchronously
                                                            Navigator.pop(
                                                                context);
                                                            //โหลดก่อนจะไปหน้าต่อไป
                                                            // ignore: use_build_context_synchronously
                                                            showDialog(
                                                              context: context,
                                                              builder:
                                                                  (context) {
                                                                return AlertDialog(
                                                                  content:
                                                                      SizedBox(
                                                                    height: MyConstant
                                                                        .setMediaQueryWidth(
                                                                            context,
                                                                            400),
                                                                    child:
                                                                        Column(
                                                                      mainAxisAlignment:
                                                                          MainAxisAlignment
                                                                              .center,
                                                                      children: [
                                                                        Image
                                                                            .asset(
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
                                                                            color:
                                                                                Color(0xFF103533),
                                                                            fontWeight:
                                                                                FontWeight.bold,
                                                                          ),
                                                                        ),
                                                                        SizedBox(
                                                                          height:
                                                                              10.h,
                                                                        ),
                                                                        Text(
                                                                          "รายการขอเอกสารสำเร็จ",
                                                                          style:
                                                                              TextStyle(
                                                                            fontSize:
                                                                                19.sp,
                                                                            color:
                                                                                Colors.grey.shade500,
                                                                            fontWeight:
                                                                                FontWeight.normal,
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
                                                                              Navigator.pushReplacement(
                                                                                context,
                                                                                MaterialPageRoute(
                                                                                  builder: (context) => const Bottombar(),
                                                                                ),
                                                                              );
                                                                            },
                                                                            child:
                                                                                Container(
                                                                              decoration: BoxDecoration(
                                                                                color: Color(0xFF103533),
                                                                                borderRadius: BorderRadius.circular(5),
                                                                              ),
                                                                              child: Padding(
                                                                                padding: const EdgeInsets.all(8),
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
                                                                  // actions: [
                                                                  //   Navigator.of(context).pop();
                                                                  // ],
                                                                );
                                                              },
                                                            );
                                                          }
                                                        }
                                                      },
                                                      style: ButtonStyle(
                                                        fixedSize:
                                                            MaterialStateProperty
                                                                .all<Size>(
                                                          Size(
                                                            250,
                                                            MyConstant
                                                                .setMediaQueryWidth(
                                                                    context,
                                                                    40),
                                                          ),
                                                        ),
                                                        backgroundColor:
                                                            MaterialStateProperty
                                                                .all<Color>(
                                                          const Color(
                                                              0xFF103533), // กำหนดสีพื้นหลังของปุ่ม
                                                        ),
                                                        shape: MaterialStateProperty
                                                            .all<
                                                                RoundedRectangleBorder>(
                                                          RoundedRectangleBorder(
                                                            borderRadius:
                                                                BorderRadius
                                                                    .circular(
                                                                        10), // กำหนดรัศมีของเส้นขอบปุ่ม
                                                          ),
                                                        ),
                                                      ),
                                                      child: Text(
                                                        'ส่ง',
                                                        style: TextStyle(
                                                          fontSize: MyConstant
                                                              .setMediaQueryWidth(
                                                                  context, 30),
                                                          fontWeight:
                                                              FontWeight.w400,
                                                          color: Colors.white,
                                                        ),
                                                      ),
                                                    ),
                                                    const SizedBox(
                                                      height: 20,
                                                    )
                                                  ],
                                                )
                                              : ElevatedButton(
                                                  onPressed: () async {
                                                    if (chosesentRadio ==
                                                        'แชทพนักงาน') {
                                                      isSelectedReceiptNo =
                                                          true;
                                                      Navigator
                                                          .pushAndRemoveUntil(
                                                        context,
                                                        MaterialPageRoute(
                                                            builder: (context) =>
                                                                const Bottombar(
                                                                  pageIndex: 3,
                                                                )),
                                                        (Route<dynamic>
                                                                route) =>
                                                            false,
                                                      );
                                                    }
                                                  },
                                                  style: ButtonStyle(
                                                    fixedSize:
                                                        MaterialStateProperty
                                                            .all<Size>(
                                                      Size(
                                                        250,
                                                        MyConstant
                                                            .setMediaQueryWidth(
                                                                context, 40),
                                                      ),
                                                    ),
                                                    backgroundColor:
                                                        MaterialStateProperty
                                                            .all<Color>(
                                                      const Color(
                                                          0xFF103533), // กำหนดสีพื้นหลังของปุ่ม
                                                    ),
                                                    shape: MaterialStateProperty
                                                        .all<
                                                            RoundedRectangleBorder>(
                                                      RoundedRectangleBorder(
                                                        borderRadius:
                                                            BorderRadius.circular(
                                                                10), // กำหนดรัศมีของเส้นขอบปุ่ม
                                                      ),
                                                    ),
                                                  ),
                                                  child: Text(
                                                    'แชทกับเจ้าหน้าที่',
                                                    style: TextStyle(
                                                      fontSize: MyConstant
                                                          .setMediaQueryWidth(
                                                              context, 24),
                                                      fontWeight:
                                                          FontWeight.w400,
                                                      color: Colors.white,
                                                    ),
                                                  ),
                                                ),
                                    ],
                                  ),
                                ],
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
    );
  }

  Widget selectTypemonth() => FormHelper.dropDownWidget(
        context,
        "กรุณาเลือกเดือนที่ต้องการ",
        currentValue,
        monthlist,
        (onChangedVal) {
          currentValue = onChangedVal;
          debugPrint("Selected YearMonth type = $onChangedVal");
          setState(() {});
        },
        (onValidateVal) {
          if (onValidateVal == null) {
            return "ไม่พบข้อมูล";
          }
          return null;
        },
        borderColor: Colors.grey.shade200,
        borderFocusColor: Colors.grey.shade200,
        borderWidth: 1,
        borderRadius: 10,
        hintFontSize: ResponsiveWidthContext.isTablet(context)
            ? MyConstant.setMediaQueryWidth(context, 15)
            : ResponsiveWidthContext.isTablet11(context) ||
                    ResponsiveWidthContext.isTabletMini(context)
                ? MyConstant.setMediaQueryWidth(context, 16)
                : MyConstant.setMediaQueryWidth(context, 20),
        paddingLeft: 0,
        paddingRight: 0,
        contentPadding: 20,
      );

  // Widget selectPovinType() => FormHelper.dropDownWidget(
  //       context,
  //       "เลือกจังหวัด",
  //       currentProvin,
  //       provin,
  //       (onChangedVal) {
  //         currentProvin = onChangedVal;
  //         debugPrint("เลือกจังหวัด = $onChangedVal");
  //         for (var province in provin) {
  //           if (province["id"].toString == onChangedVal.toString) {
  //             nameProvin = province["name"].toString();
  //             print(nameProvin);
  //           }
  //         }
  //         setState(() {
  //           district = DISTRICT
  //               .where((element) => element["parentid"] == currentProvin)
  //               .toList();
  //           district.sort((a, b) {
  //             String nameA = a["name"].toString();
  //             String nameB = b["name"].toString();
  //             return nameA.compareTo(nameB);
  //           });
  //         });
  //       },
  //       (onValidateVal) {
  //         if (onValidateVal == null ||
  //             nameProvin == null ||
  //             nameProvin!.isEmpty) {
  //           return "กรุณาเลือกจังหวัด";
  //         }
  //         return null;
  //       },
  //       borderColor: Colors.grey.shade300,
  //       borderFocusColor: Colors.grey.shade200,
  //       borderWidth: 1,
  //       borderRadius: 10,
  //       hintFontSize: ResponsiveWidthContext.isTablet(context)
  //           ? MyConstant.setMediaQueryWidth(context, 14)
  //           : ResponsiveWidthContext.isTablet11(context)
  //               ? MyConstant.setMediaQueryWidth(context, 16)
  //               : MyConstant.setMediaQueryWidth(context, 18),
  //       paddingLeft: 0,
  //       paddingRight: 0,
  //       contentPadding: 20,
  //     );

  // Widget selectDistrict() => FormHelper.dropDownWidget(
  //       context,
  //       "เลือกเขต",
  //       currentDistrict,
  //       district,
  //       (onChangedVal) {
  //         currentDistrict = onChangedVal;
  //         debugPrint("เลือกเขต = $onChangedVal");
  //         for (var districtLoop in district) {
  //           if (districtLoop["id"].toString == onChangedVal.toString) {
  //             nameDistrict = districtLoop["name"].toString();
  //             print(nameDistrict);
  //           }
  //         }
  //         setState(() {
  //           subdistrict = SUBDISTRICT
  //               .where((element) => element["parentid"] == currentDistrict)
  //               .toList();
  //         });
  //       },
  //       (onValidateVal) {
  //         if (onValidateVal == null) {
  //           return "กรุณาเลือกเขต";
  //         }
  //         return null;
  //       },
  //       borderColor: Colors.grey.shade300,
  //       borderFocusColor: Colors.grey.shade200,
  //       borderWidth: 1,
  //       borderRadius: 10,
  //       hintFontSize: ResponsiveWidthContext.isTablet(context)
  //           ? MyConstant.setMediaQueryWidth(context, 14)
  //           : ResponsiveWidthContext.isTablet11(context)
  //               ? MyConstant.setMediaQueryWidth(context, 16)
  //               : MyConstant.setMediaQueryWidth(context, 18),
  //       paddingLeft: 0,
  //       paddingRight: 0,
  //       contentPadding: 20,
  //     );

  // Widget selectSubdistrict() => FormHelper.dropDownWidget(
  //       context,
  //       "เลือกแขวง",
  //       currentSubdistrict,
  //       subdistrict,
  //       (onChangedVal) {
  //         currentSubdistrict = onChangedVal;
  //         debugPrint("Selected YearMonth type = $onChangedVal");
  //         for (var subdistrictLoop in subdistrict) {
  //           if (subdistrictLoop["id"].toString == onChangedVal.toString) {
  //             nameSubdistrict = subdistrictLoop["name"].toString();
  //             print(nameSubdistrict);
  //           }
  //         }
  //         setState(() {
  //           postcode = POSTCODE
  //               .where((element) => element["parentid"] == currentSubdistrict)
  //               .toList();
  //         });
  //       },
  //       (onValidateVal) {
  //         if (onValidateVal == null) {
  //           return "กรุณาเลือกแขวง";
  //         }
  //         return null;
  //       },
  //       borderColor: Colors.grey.shade300,
  //       borderFocusColor: Colors.grey.shade200,
  //       borderWidth: 1,
  //       borderRadius: 10,
  //       hintFontSize: ResponsiveWidthContext.isTablet(context)
  //           ? MyConstant.setMediaQueryWidth(context, 14)
  //           : ResponsiveWidthContext.isTablet11(context)
  //               ? MyConstant.setMediaQueryWidth(context, 16)
  //               : MyConstant.setMediaQueryWidth(context, 18),
  //       paddingLeft: 0,
  //       paddingRight: 0,
  //       contentPadding: 20,
  //     );

  // Widget selectPostcode() => FormHelper.dropDownWidget(
  //       context,
  //       "เลือกรหัสไปรษณีย์",
  //       currentPostcode,
  //       postcode,
  //       (onChangedVal) {
  //         currentPostcode = onChangedVal;
  //         debugPrint("Selected YearMonth type = $onChangedVal");
  //         for (var postcodetLoop in postcode) {
  //           if (postcodetLoop["id"].toString == onChangedVal.toString) {
  //             namePostcode = postcodetLoop["name"].toString();
  //             print(namePostcode);
  //           }
  //         }
  //         setState(() {});
  //       },
  //       (onValidateVal) {
  //         if (onValidateVal == null) {
  //           return "กรุณาเลือกรหัสไปรษณีย์";
  //         }
  //         return null;
  //       },
  //       borderColor: Colors.grey.shade300,
  //       borderFocusColor: Colors.grey.shade200,
  //       borderWidth: 1,
  //       borderRadius: 10,
  //       hintFontSize: ResponsiveWidthContext.isTablet(context)
  //           ? MyConstant.setMediaQueryWidth(context, 14)
  //           : ResponsiveWidthContext.isTablet11(context)
  //               ? MyConstant.setMediaQueryWidth(context, 16)
  //               : MyConstant.setMediaQueryWidth(context, 18),
  //       paddingLeft: 0,
  //       paddingRight: 0,
  //       contentPadding: 20,
  //     );
}
