import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../config/api_config.dart';
import '../models/staff.dart';
import 'api_service.dart';

class AuthService {
  static const String _staffKey = 'staff_data';

  /// Login with app_access_key
  static Future<({bool success, String message, Staff? staff})> login(
    String accessKey,
  ) async {
    final response = await ApiService.post(
      ApiConfig.staffLogin,
      {'app_access_key': accessKey.trim()},
      withAuth: false,
    );

    if (response['success'] == true) {
      final data = response['data'] as Map<String, dynamic>;
      final token = data['token'] as String;
      final staffData = data['staff'] as Map<String, dynamic>;

      await ApiService.setToken(token);
      final staff = Staff.fromJson(staffData);
      await _saveStaff(staff);

      return (success: true, message: 'Login berhasil', staff: staff);
    }

    return (
      success: false,
      message: (response['message'] as String?) ?? 'Login gagal',
      staff: null,
    );
  }

  /// Logout
  static Future<void> logout() async {
    await ApiService.clearToken();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_staffKey);
  }

  /// Get saved staff data
  static Future<Staff?> getSavedStaff() async {
    final prefs = await SharedPreferences.getInstance();
    final staffJson = prefs.getString(_staffKey);
    if (staffJson == null) return null;
    try {
      return Staff.fromJson(jsonDecode(staffJson));
    } catch (_) {
      return null;
    }
  }

  /// Check if logged in
  static Future<bool> isLoggedIn() async {
    final token = await ApiService.getToken();
    final staff = await getSavedStaff();
    return token != null && staff != null;
  }

  /// Save staff data locally
  static Future<void> _saveStaff(Staff staff) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_staffKey, jsonEncode(staff.toJson()));
  }
}
