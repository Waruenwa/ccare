import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:mobile_chaseapp/screen/profile/component/form_profile.dart';
import 'package:mobile_chaseapp/screen/profile/component/navbar_edit.dart';

class EditProfile extends StatefulWidget {
  const EditProfile({super.key});

  @override
  State<EditProfile> createState() => _EditProfileState();
}

class _EditProfileState extends State<EditProfile> {
  @override
  void initState() {
    super.initState();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
        body: Stack(
      children: [
        const Column(
          children: [
            NavbarEdit(),
          ],
        ),
        Container(
          margin: const EdgeInsets.only(top: kToolbarHeight + 80).h,
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.only(
              topLeft: Radius.circular(30),
              topRight: Radius.circular(30),
            ),
          ),
          child: const Column(
            children: [
              FormProfile(),
            ],
          ),
        ),
      ],
    ));
  }
}
