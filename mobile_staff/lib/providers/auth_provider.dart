import 'package:flutter/material.dart';
import '../models/staff.dart';
import '../services/auth_service.dart';

class AuthProvider extends ChangeNotifier {
  Staff? _staff;
  bool _isLoading = true;
  String? _error;

  Staff? get staff => _staff;
  bool get isAuthenticated => _staff != null;
  bool get isLoading => _isLoading;
  String? get error => _error;

  AuthProvider() {
    _initAuth();
  }

  Future<void> _initAuth() async {
    _isLoading = true;
    notifyListeners();

    _staff = await AuthService.getSavedStaff();
    
    _isLoading = false;
    notifyListeners();
  }

  Future<bool> login(String accessKey) async {
    _isLoading = true;
    _error = null;
    notifyListeners();

    final result = await AuthService.login(accessKey);

    if (result.success) {
      _staff = result.staff;
      _isLoading = false;
      notifyListeners();
      return true;
    } else {
      _error = result.message;
      _isLoading = false;
      notifyListeners();
      return false;
    }
  }

  Future<void> logout() async {
    await AuthService.logout();
    _staff = null;
    notifyListeners();
  }
}
