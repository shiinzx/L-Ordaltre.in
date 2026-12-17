class CheckinResult {
  final bool success;
  final String statusCode;
  final String message;
  final String? checkinId;
  final String? ticketId;
  final String? qrCodeHash;
  final String? buyerName;
  final String? buyerEmail;
  final String? eventName;
  final String? eventDate;
  final String? venueName;
  final String? tierName;
  final String? status;
  final String? checkedInAt;
  final String? checkedInBy;
  final String? gate;
  final String? checkedInGate;

  CheckinResult({
    required this.success,
    required this.statusCode,
    required this.message,
    this.checkinId,
    this.ticketId,
    this.qrCodeHash,
    this.buyerName,
    this.buyerEmail,
    this.eventName,
    this.eventDate,
    this.venueName,
    this.tierName,
    this.status,
    this.checkedInAt,
    this.checkedInBy,
    this.gate,
    this.checkedInGate,
  });

  factory CheckinResult.fromJson(Map<String, dynamic> json) {
    final data = json['data'] as Map<String, dynamic>? ?? {};
    return CheckinResult(
      success: json['success'] ?? false,
      statusCode: json['status_code'] ?? 'UNKNOWN',
      message: json['message'] ?? '',
      checkinId: data['checkin_id'],
      ticketId: data['ticket_id'],
      qrCodeHash: data['qr_code_hash'],
      buyerName: data['buyer_name'],
      buyerEmail: data['buyer_email'],
      eventName: data['event_name'],
      eventDate: data['event_date'],
      venueName: data['venue_name'],
      tierName: data['tier_name'],
      status: data['status'],
      checkedInAt: data['checked_in_at'],
      checkedInBy: data['checked_in_by'],
      gate: data['gate'],
      checkedInGate: data['checked_in_gate'],
    );
  }

  bool get isValid => success && statusCode == 'VALID';
  bool get isAlreadyUsed => statusCode == 'ALREADY_USED';
  bool get isNotFound => statusCode == 'TICKET_NOT_FOUND';
  bool get isWrongEvent => statusCode == 'WRONG_EVENT';
  bool get isCancelled => statusCode == 'TICKET_CANCELLED';
}
