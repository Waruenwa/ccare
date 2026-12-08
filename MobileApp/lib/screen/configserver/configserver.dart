import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:get/get.dart';
import 'package:mobile_chaseapp/getcontroller/getconfig.dart';

class ConfigScreen extends StatefulWidget {
  const ConfigScreen({super.key});

  @override
  State<ConfigScreen> createState() => _ConfigScreenState();
}

class _ConfigScreenState extends State<ConfigScreen> {
  final ConfigserverController _configserverController =
      Get.find<ConfigserverController>();

  @override
  void initState() {
    super.initState();
    _configserverController.getStatusServer();
  }

  @override
  Widget build(BuildContext context) {
    double width = MediaQuery.of(context).size.width;
    double height = MediaQuery.of(context).size.height;

    return Scaffold(
      body: Obx(() {
        // ตรวจสอบค่าจาก titlename และ detailname
        if (_configserverController.titlename.value.isEmpty ||
            _configserverController.detailname.value.isEmpty) {
          return Center(
            child:
                CircularProgressIndicator(), // แสดง loading ถ้ายังไม่มีข้อมูล
          );
        }
        return Stack(
          children: [
            Container(
              color: Color(0xFF305553),
              width: width,
              height: height,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Image.asset(
                    'assets/image/w_Arma.png',
                    fit: BoxFit.cover,
                    height: 100.h,
                  ),
                  SizedBox(
                    height: 30.h,
                  ),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(
                        _configserverController.titlename.value ??
                            'ประกาศ', // ใช้ค่าจาก detailname
                        style: TextStyle(
                          fontSize: 26.sp,
                          color: Colors.white,
                        ),
                      ),
                    ],
                  ),
                  SizedBox(
                    height: 10.h,
                  ),
                  Container(
                    padding: EdgeInsets.symmetric(horizontal: 20),
                    child: Text(
                      _configserverController.detailname.value ??
                          'ขอแจ้งปิดปรับปรุงระบบ Arma เป็นการชั่วคราวเพื่อพัฒนาประสิทธิภาพการให้บริการให้ดียิ่งขึ้นขออภัยในความไม่สะดวกมา ณ โอกาสนี้     สอบถามเพิ่มเติมได้ที่ 02-821-1055', // ใช้ค่าจาก detailname
                      style: TextStyle(
                        fontSize: 21.sp,
                        color: Colors.white,
                      ),
                      textAlign:
                          TextAlign.start, // จัดตำแหน่งข้อความให้อยู่ตรงกลาง
                    ),
                  ),
                ],
              ),
            ),
          ],
        );
      }),
    );
  }
}
