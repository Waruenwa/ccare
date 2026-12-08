import 'package:get/get.dart';
import 'package:mobile_chaseapp/services/authenticated_http_client.dart';
import 'package:mobile_chaseapp/services/base_service.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';
import 'dart:convert';

class CustomerController extends GetxController {
  Rx<String?> idcard = Rx<String?>(null);
  Rx<String?> typeCustomer = Rx<String?>(null);
  final AuthenticatedHttpClient client = AuthenticatedHttpClient();
  final _baseService = BaseService();

  Future<void> fetchUserProfile() async {
    try {
      final secureStorage = SecureStorageService();
      idcard.value = await secureStorage.getIdCard();

      // ถ้า idCard ไม่ใช่ null ให้เรียก fetchtypeCustomer เพื่อดึงข้อมูลประเภทลูกค้า
      if (idcard.value != null) {
        fetchtypeCustomer();
      }
    } catch (error) {
// print(error);
      Get.snackbar('Error', 'Failed to load user profile');
    }
  }

  void fetchtypeCustomer() async {
    try {
      final response =
          await client.getUri('${_baseService.domain}get_typecustomer');

      if (response.statusCode == 200) {
        var jsonData = json.decode(response.body);
        // อัปเดตค่า typeCustomer ด้วยข้อมูลที่ได้รับจาก API
        typeCustomer.value = jsonData['type_customer'];
      } else {
        Get.snackbar('Error', 'Failed to fetch customer type');
      }
    } catch (e) {
      Get.snackbar('Error', 'Something went wrong');
    }
  }
}
