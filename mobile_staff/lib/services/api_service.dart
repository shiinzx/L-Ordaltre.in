import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../config/api_config.dart';

class ApiService {
  static String? _token;

  static Future<void> setToken(String token) async {
    _token = token;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('staff_token', token);
  }

  static Future<String?> getToken() async {
    if (_token != null) return _token;
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString('staff_token');
    return _token;
  }

  static Future<void> clearToken() async {
    _token = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('staff_token');
  }

  static Map<String, String> _headers({bool withAuth = true}) {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (withAuth && _token != null) {
      headers['Authorization'] = 'Bearer $_token';
    }
    return headers;
  }

  static Future<Map<String, dynamic>> post(
    String url,
    Map<String, dynamic> body, {
    bool withAuth = true,
  }) async {
    try {
      if (withAuth && _token == null) {
        await getToken();
      }
      final response = await http
          .post(
            Uri.parse(url),
            headers: _headers(withAuth: withAuth),
            body: jsonEncode(body),
          )
          .timeout(ApiConfig.connectionTimeout);

      return _parseResponse(response);
    } catch (e) {
      return {
        'success': false,
        'status_code': 'NETWORK_ERROR',
        'message': 'Koneksi gagal. Periksa jaringan Anda.',
        '_error': e.toString(),
      };
    }
  }

  static Future<Map<String, dynamic>> get(
    String url, {
    Map<String, String>? queryParams,
  }) async {
    try {
      if (_token == null) {
        await getToken();
      }
      var uri = Uri.parse(url);
      if (queryParams != null) {
        uri = uri.replace(queryParameters: queryParams);
      }

      final response = await http
          .get(uri, headers: _headers())
          .timeout(ApiConfig.connectionTimeout);

      return _parseResponse(response);
    } catch (e) {
      return {
        'success': false,
        'status_code': 'NETWORK_ERROR',
        'message': 'Koneksi gagal. Periksa jaringan Anda.',
        '_error': e.toString(),
      };
    }
  }

  static Map<String, dynamic> _parseResponse(http.Response response) {
    try {
      final body = jsonDecode(response.body) as Map<String, dynamic>;
      // Inject HTTP status for error handling
      body['_httpStatus'] = response.statusCode;
      return body;
    } catch (e) {
      return {
        'success': false,
        'status_code': 'PARSE_ERROR',
        'message': 'Response tidak valid dari server',
        '_httpStatus': response.statusCode,
      };
    }
  }
}
