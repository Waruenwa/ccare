import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:intl/intl.dart';
import 'package:mobile_chaseapp/model/respon_accuser.dart';
import 'package:mobile_chaseapp/utils/my_constant.dart';
import 'package:mobile_chaseapp/utils/responsive_width__context.dart';

class CardUser extends StatelessWidget {
  final Datum data;

  const CardUser({super.key, required this.data});

  @override
  Widget build(BuildContext context) {
    // final thaiBahtFormat = NumberFormat.currency(locale: 'th_TH', symbol: '');
    final formattedDate = DateFormat("dd-MM-yyyy");

    String formatCurrency(double amount) {
      final formatter = NumberFormat("#,###.00", "th");
      return formatter.format(amount);
    }

    return Card(
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
      ),
      elevation: 2,
      child: Container(
        decoration: const BoxDecoration(
          image: DecorationImage(
            image: AssetImage('assets/image/bgcard.png'),
            fit: BoxFit.cover,
          ),
        ),
        child: Padding(
          padding: EdgeInsets.symmetric(
            horizontal: 10.w,
            vertical: 18.h,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              SizedBox(
                width: double.infinity,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    data.companyId == 'RWAY'
                        ? Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Resolution Way Co., Ltd.',
                                style: TextStyle(
                                  fontSize: ResponsiveWidthContext
                                          .isMobileFoldVertical(context)
                                      ? MyConstant.setMediaQueryWidth(
                                          context, 20)
                                      : MyConstant.setMediaQueryWidth(
                                          context, 20),
                                  fontWeight: FontWeight.normal,
                                  height: 0.06,
                                  color: Color(0xFF5C5C5C),
                                  //color: Colors.grey.shade600,
                                ),
                              ),
                              SizedBox(
                                height: 5.h,
                              ),
                              Text(
                                'บริษัท รีโซลูชั่น เวย์ จำกัด',
                                style: TextStyle(
                                  fontSize: ResponsiveWidthContext
                                          .isMobileFoldVertical(context)
                                      ? MyConstant.setMediaQueryWidth(
                                          context, 20)
                                      : MyConstant.setMediaQueryWidth(
                                          context, 20),
                                  fontWeight: FontWeight.normal,
                                  color: Color(0xFF5C5C5C),
                                ),
                              ),
                            ],
                          )
                        : data.companyId == 'CFAA' || data.companyId == 'CFAM'
                            ? Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'CF Asia Asset Management Co., Ltd.',
                                    style: TextStyle(
                                      fontSize: ResponsiveWidthContext
                                              .isMobileFoldVertical(context)
                                          ? MyConstant.setMediaQueryWidth(
                                              context, 20)
                                          : MyConstant.setMediaQueryWidth(
                                              context, 19),
                                      fontWeight: FontWeight.normal,
                                      height: 0.06,
                                      color: Color(0xFF5C5C5C),
                                      //color: Colors.grey.shade600,
                                    ),
                                  ),
                                  SizedBox(
                                    height: 5.h,
                                  ),
                                  Text(
                                    'บริษัท บริหารสินทรัพย์ ซีเอฟ เอเชีย จำกัด',
                                    style: TextStyle(
                                      fontSize: ResponsiveWidthContext
                                              .isMobileFoldVertical(context)
                                          ? MyConstant.setMediaQueryWidth(
                                              context, 20)
                                          : MyConstant.setMediaQueryWidth(
                                              context, 19),
                                      fontWeight: FontWeight.normal,
                                      color: Color(0xFF5C5C5C),
                                    ),
                                  ),
                                ],
                              )
                            : Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Courts Megastore (Thailand) Co., Ltd.',
                                    style: TextStyle(
                                      fontSize: ResponsiveWidthContext
                                              .isMobileFoldVertical(context)
                                          ? MyConstant.setMediaQueryWidth(
                                              context, 18)
                                          : MyConstant.setMediaQueryWidth(
                                              context, 17),
                                      fontWeight: FontWeight.normal,
                                      height: 0.06,
                                      color: Color(0xFF5C5C5C),
                                      //color: Colors.grey.shade600,
                                    ),
                                  ),
                                  SizedBox(
                                    height: 5.h,
                                  ),
                                  Text(
                                    'บริษัท คอร์ทส์ เม็กก้าสโตร์ (ประเทศไทย) จำกัด',
                                    style: TextStyle(
                                      fontSize: ResponsiveWidthContext
                                              .isMobileFoldVertical(context)
                                          ? MyConstant.setMediaQueryWidth(
                                              context, 18)
                                          : MyConstant.setMediaQueryWidth(
                                              context, 17),
                                      fontWeight: FontWeight.normal,
                                      color: Color(0xFF5C5C5C),
                                    ),
                                  ),
                                ],
                              ),
                    Column(
                      children: [
                        data.companyId == 'RWAY' ||
                                data.companyId == 'CFAA' ||
                                data.companyId == 'CFAM'
                            ? Image.asset(
                                'assets/image/${data.companyId == 'CFAA' || data.companyId == 'CFAM' ? 'cfam.png' : data.companyId == 'RWAY' ? 'rway.png' : 'courts.png'}',
                                height:
                                    MyConstant.setMediaQueryWidth(context, 15),
                                fit: BoxFit.cover,
                              )
                            : Image.asset(
                                'assets/image/${data.companyId == 'CFAA' || data.companyId == 'CFAM' ? 'cfam.png' : data.companyId == 'RWAY' ? 'rway.png' : 'courts.png'}',
                                height: ResponsiveWidthContext
                                        .isMobileFoldVertical(context)
                                    ? MyConstant.setMediaQueryWidth(context, 15)
                                    : MyConstant.setMediaQueryWidth(
                                        context,
                                        13,
                                      ),
                                fit: BoxFit.cover,
                              ),
                        SizedBox(
                          height: 20.h,
                        )
                      ],
                    )
                  ],
                ),
              ),
              SizedBox(
                height: 7.h,
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'ภาระหนี้คงเหลือ (บาท)',
                    style: TextStyle(
                      fontWeight: FontWeight.normal,
                      fontSize: MyConstant.setMediaQueryWidth(context, 23),
                      height: 1.2,
                      color: Colors.black,
                    ),
                  ),
                  // data.flagCode == 'CLS' || data.flagCode == 'CLSW'
                  //     ? Text(
                  //         '(ปิดบัญชีแล้ว)',
                  //         style: TextStyle(
                  //             fontWeight: FontWeight.bold,
                  //             fontSize: 18.sp,
                  //             height: 1.2,
                  //             color: Colors.teal.shade500),
                  //       )
                  //     : data.legalType == 'ยังไม่ได้ฟ้อง' &&
                  //             (data.calType == 'D' || data.calType == 'K')
                  //         ? Column(
                  //             children: [
                  //               Text(
                  //                 data.osBalance != null
                  //                     ? formatCurrency(data.osBalance)
                  //                     : '',
                  //                 style: TextStyle(
                  //                   fontSize: MyConstant.setMediaQueryWidth(
                  //                       context, 30),
                  //                   fontWeight: FontWeight.bold,
                  //                   height: 1.2,
                  //                   color: const Color(0xFF103533),
                  //                 ),
                  //               ),
                  //               SizedBox(
                  //                 height: 5.h,
                  //               ),
                  //             ],
                  //           )
                  //         : data.calType == '' || data.calType == null
                  //             ? Column(
                  //                 children: [
                  //                   Text(
                  //                     'กรุณาติดต่อเจ้าหน้าที่เพื่อตรวจสอบยอดหนี้คงค้าง',
                  //                     style: TextStyle(
                  //                       fontSize: MyConstant.setMediaQueryWidth(
                  //                           context, 19),
                  //                       fontWeight: FontWeight.bold,
                  //                       height: 1.3,
                  //                       // color: const Color(0xFF103533),
                  //                     ),
                  //                   ),
                  //                   SizedBox(
                  //                     height: 5.h,
                  //                   ),
                  //                 ],
                  //               )
                  //             : data.legalType == 'ฟ้องแล้วยังไม่พิพากษา' ||
                  //                     data.legalType ==
                  //                         'พิพากษาแล้วยังไม่ยืนยัน'
                  //                 ? Column(
                  //                     crossAxisAlignment:
                  //                         CrossAxisAlignment.start,
                  //                     children: [
                  //                       Text(
                  //                         data.lawsuiteAmount != null
                  //                             ? formatCurrency(
                  //                                 data.lawsuiteAmount!)
                  //                             : '',
                  //                         style: TextStyle(
                  //                           fontSize:
                  //                               MyConstant.setMediaQueryWidth(
                  //                                   context, 25),
                  //                           fontWeight: FontWeight.bold,
                  //                           height: 1.2,
                  //                           color: const Color(0xFF103533),
                  //                         ),
                  //                       ),
                  //                       Text(
                  //                         'ยอดหนี้ ณ วันที่ ${formattedDate.format(
                  //                           DateTime.parse(
                  //                               data.lawsuiteDate.toString()),
                  //                         )} ',
                  //                         style: TextStyle(
                  //                           fontSize:
                  //                               MyConstant.setMediaQueryWidth(
                  //                                   context, 17),
                  //                           height: 1.2,
                  //                           color: const Color(0xFF103533),
                  //                         ),
                  //                       ),
                  //                       Text(
                  //                         'กรุณาติดต่อเจ้าหน้าที่เพื่อตรวจสอบยอดหนี้คงค้าง',
                  //                         style: TextStyle(
                  //                           fontSize:
                  //                               MyConstant.setMediaQueryWidth(
                  //                                   context, 17),
                  //                           height: 1.2,
                  //                           color: const Color(0xFF103533),
                  //                         ),
                  //                       ),
                  //                       SizedBox(
                  //                         height: 5.h,
                  //                       )
                  //                     ],
                  //                   )
                  //                 : data.legalType == 'ยืนยันคำพิพากษาแล้ว'
                  //                     ? Column(
                  //                         crossAxisAlignment:
                  //                             CrossAxisAlignment.start,
                  //                         children: [
                  //                           Text(
                  //                             data.osBalance != null
                  //                                 ? formatCurrency(
                  //                                     data.osBalance)
                  //                                 : '',
                  //                             style: TextStyle(
                  //                               fontSize: MyConstant
                  //                                   .setMediaQueryWidth(
                  //                                       context, 25),
                  //                               fontWeight: FontWeight.bold,
                  //                               height: 1.2,
                  //                               color: const Color(0xFF103533),
                  //                             ),
                  //                           ),
                  //                           Text(
                  //                             'ยอดหนี้ ณ วันที่ ${formattedDate.format(
                  //                               DateTime.parse(
                  //                                   data.reportAsOf.toString()),
                  //                             )} ',
                  //                             style: TextStyle(
                  //                               fontSize: MyConstant
                  //                                   .setMediaQueryWidth(
                  //                                       context, 17),
                  //                               height: 1.0,
                  //                             ),
                  //                           ),
                  //                           SizedBox(
                  //                             height: 5.h,
                  //                           )
                  //                         ],
                  //                       )
                  //                     : SizedBox()
                  data.flagCode == 'CLS' || data.flagCode == 'CLSW'
                      ? Text(
                          '(ปิดบัญชีแล้ว)',
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 18.sp,
                            height: 1.2,
                            color: Colors.teal.shade500,
                          ),
                        )
                      : data.legalType == 'ยืนยันคำพิพากษาแล้ว'
                          ? Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  data.osBalance != null
                                      ? formatCurrency(data.osBalance)
                                      : '',
                                  style: TextStyle(
                                    fontSize: MyConstant.setMediaQueryWidth(
                                        context, 25),
                                    fontWeight: FontWeight.bold,
                                    height: 1.2,
                                    color: const Color(0xFF103533),
                                  ),
                                ),
                                Text(
                                  'ยอดหนี้ ณ วันที่ ${formattedDate.format(
                                    DateTime.parse(data.reportAsOf.toString()),
                                  )} ',
                                  style: TextStyle(
                                    fontSize: MyConstant.setMediaQueryWidth(
                                        context, 17),
                                    height: 1.0,
                                  ),
                                ),
                                SizedBox(height: 5.h),
                              ],
                            )
                          // กลุ่ม "ยังไม่ได้ฟ้อง" ก่อน แล้วค่อยเช็ค calType ด้านใน
                          : data.legalType == 'ยังไม่ได้ฟ้อง'
                              ? (data.calType == null || data.calType == ''
                                  // calType ว่าง/null
                                  ? Column(
                                      children: [
                                        Text(
                                          'กรุณาติดต่อเจ้าหน้าที่เพื่อตรวจสอบยอดหนี้คงค้าง',
                                          style: TextStyle(
                                            fontSize:
                                                MyConstant.setMediaQueryWidth(
                                                    context, 19),
                                            fontWeight: FontWeight.bold,
                                            height: 1.3,
                                          ),
                                        ),
                                        SizedBox(height: 5.h),
                                      ],
                                    )
                                  // calType = D หรือ K
                                  : (data.calType == 'D' || data.calType == 'K')
                                      ? Column(
                                          children: [
                                            Text(
                                              data.osBalance != null
                                                  ? formatCurrency(
                                                      data.osBalance)
                                                  : '',
                                              style: TextStyle(
                                                fontSize: MyConstant
                                                    .setMediaQueryWidth(
                                                        context, 30),
                                                fontWeight: FontWeight.bold,
                                                height: 1.2,
                                                color: const Color(0xFF103533),
                                              ),
                                            ),
                                            SizedBox(height: 5.h),
                                          ],
                                        )
                                      // ยังไม่ได้ฟ้อง แต่ calType เป็นค่าอื่น
                                      : SizedBox())
                              : (data.legalType == 'ฟ้องแล้วยังไม่พิพากษา' ||
                                      data.legalType ==
                                          'พิพากษาแล้วยังไม่ยืนยัน')
                                  ? Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          data.lawsuiteAmount != null
                                              ? formatCurrency(
                                                  data.lawsuiteAmount!)
                                              : '',
                                          style: TextStyle(
                                            fontSize:
                                                MyConstant.setMediaQueryWidth(
                                                    context, 25),
                                            fontWeight: FontWeight.bold,
                                            height: 1.2,
                                            color: const Color(0xFF103533),
                                          ),
                                        ),
                                        Text(
                                          'ยอดหนี้ ณ วันที่ ${formattedDate.format(
                                            DateTime.parse(
                                                data.lawsuiteDate.toString()),
                                          )} ',
                                          style: TextStyle(
                                            fontSize:
                                                MyConstant.setMediaQueryWidth(
                                                    context, 17),
                                            height: 1.2,
                                            color: const Color(0xFF103533),
                                          ),
                                        ),
                                        Text(
                                          'กรุณาติดต่อเจ้าหน้าที่เพื่อตรวจสอบยอดหนี้คงค้าง',
                                          style: TextStyle(
                                            fontSize:
                                                MyConstant.setMediaQueryWidth(
                                                    context, 17),
                                            height: 1.2,
                                            color: const Color(0xFF103533),
                                          ),
                                        ),
                                        SizedBox(height: 5.h),
                                      ],
                                    )
                                  // legalType อื่น ๆ แต่ calType ว่าง/null
                                  : (data.calType == null || data.calType == '')
                                      ? Column(
                                          children: [
                                            Text(
                                              'กรุณาติดต่อเจ้าหน้าที่เพื่อตรวจสอบยอดหนี้คงค้าง',
                                              style: TextStyle(
                                                fontSize: MyConstant
                                                    .setMediaQueryWidth(
                                                        context, 19),
                                                fontWeight: FontWeight.bold,
                                                height: 1.3,
                                              ),
                                            ),
                                            SizedBox(height: 5.h),
                                          ],
                                        )
                                      : SizedBox()
                ],
              ),
              Row(
                children: [
                  Text(
                    'Name :',
                    style: TextStyle(
                      color: Color(0xFF8A8A8A),
                      fontSize: 18.sp,
                      height: 1.2,
                      fontWeight: FontWeight.normal,
                    ),
                  ),
                  SizedBox(
                    width: 5.w,
                  ),
                  Text(
                    '${data.tCustomerName} ${data.tCustomerSurname}',
                    style: TextStyle(
                      overflow: TextOverflow.ellipsis,
                      fontWeight: FontWeight.normal,
                      fontSize: 18.sp,
                      height: 1.2,
                    ),
                  ),
                ],
              ),
              SizedBox(
                height: 5.h,
              ),
              Text(
                '${data.customerId}',
                style: TextStyle(
                  fontWeight: FontWeight.normal,
                  fontSize: 18.sp,
                  height: 1.2,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
