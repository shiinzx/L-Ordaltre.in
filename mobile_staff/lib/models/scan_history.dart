class ScanHistory {
  final String checkinId;
  final String ticketId;
  final String qrCodeHash;
  final String buyerName;
  final String eventName;
  final String tierName;
  final String ticketStatus;
  final String timestamp;
  final String? gateName;
  final String onlineOffline;

  ScanHistory({
    required this.checkinId,
    required this.ticketId,
    required this.qrCodeHash,
    required this.buyerName,
    required this.eventName,
    required this.tierName,
    required this.ticketStatus,
    required this.timestamp,
    this.gateName,
    required this.onlineOffline,
  });

  factory ScanHistory.fromJson(Map<String, dynamic> json) {
    return ScanHistory(
      checkinId: json['checkin_id'] ?? '',
      ticketId: json['ticket_id'] ?? '',
      qrCodeHash: json['qr_code_hash'] ?? '',
      buyerName: json['buyer_name'] ?? '',
      eventName: json['event_name'] ?? '',
      tierName: json['tier_name'] ?? '',
      ticketStatus: json['ticket_status'] ?? '',
      timestamp: json['timestamp'] ?? '',
      gateName: json['gate_name'],
      onlineOffline: json['online_offline'] ?? 'ONLINE',
    );
  }
}
