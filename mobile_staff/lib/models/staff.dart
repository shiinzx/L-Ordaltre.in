class Staff {
  final String staffId;
  final String name;
  final String role;
  final String? email;
  final String tenantId;
  final String? tenantName;
  final String? domain;
  final String? assignedEventId;
  final String? assignedEventName;
  final String? assignedEventDate;
  final String? gateName;

  Staff({
    required this.staffId,
    required this.name,
    required this.role,
    this.email,
    required this.tenantId,
    this.tenantName,
    this.domain,
    this.assignedEventId,
    this.assignedEventName,
    this.assignedEventDate,
    this.gateName,
  });

  factory Staff.fromJson(Map<String, dynamic> json) {
    return Staff(
      staffId: json['staff_id'] ?? '',
      name: json['name'] ?? '',
      role: json['role'] ?? 'SCANNER',
      email: json['email'],
      tenantId: json['tenant_id'] ?? '',
      tenantName: json['tenant_name'],
      domain: json['domain'],
      assignedEventId: json['assigned_event_id'],
      assignedEventName: json['assigned_event_name'],
      assignedEventDate: json['assigned_event_date'],
      gateName: json['gate_name'],
    );
  }

  Map<String, dynamic> toJson() => {
    'staff_id': staffId,
    'name': name,
    'role': role,
    'email': email,
    'tenant_id': tenantId,
    'tenant_name': tenantName,
    'domain': domain,
    'assigned_event_id': assignedEventId,
    'assigned_event_name': assignedEventName,
    'assigned_event_date': assignedEventDate,
    'gate_name': gateName,
  };
}
