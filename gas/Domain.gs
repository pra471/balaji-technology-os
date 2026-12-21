/** Pure domain validation helpers; intentionally free of Apps Script services. */
function btosText_(value, maxLength) {
  var text = String(value === null || value === undefined ? '' : value).trim();
  if (maxLength && text.length > maxLength) throw new Error('Text exceeds ' + maxLength + ' characters.');
  return text;
}
function btosEmail_(value) {
  var email = btosText_(value, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  return email;
}
function btosEnum_(value, allowed, fieldName) {
  var normalized = btosText_(value, 40).toUpperCase();
  if (allowed.indexOf(normalized) < 0) throw new Error('Invalid ' + fieldName + '.');
  return normalized;
}
function btosMoney_(value, fieldName) {
  var amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1000000000000) throw new Error('Invalid ' + fieldName + '.');
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}
function btosValidateEmployeeInput_(input) {
  input = input || {};
  var name = btosText_(input.fullName, 120);
  if (name.length < 2) throw new Error('Employee name must contain at least 2 characters.');
  var departmentId = btosText_(input.departmentId, 80);
  var roleId = btosText_(input.roleId, 80);
  if (!departmentId || !roleId) throw new Error('Department and role are required.');
  var status = btosEnum_(input.status || 'ACTIVE', ['ACTIVE','INACTIVE'], 'employee status');
  var photoUrl = btosText_(input.photoUrl, 1000);
  if (photoUrl && !/^https:\/\//i.test(photoUrl)) throw new Error('Profile photo URL must use HTTPS.');
  return {
    fullName: name,
    email: btosEmail_(input.email),
    phone: btosText_(input.phone, 40),
    departmentId: departmentId,
    roleId: roleId,
    designation: btosText_(input.designation, 100),
    joiningDate: btosText_(input.joiningDate, 20),
    status: status,
    photoUrl: photoUrl
  };
}
function btosValidateDateRange_(fromDate, toDate) {
  var from = new Date(fromDate);
  var to = new Date(toDate);
  if (!fromDate || !toDate || !Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to) {
    throw new Error('Enter a valid date range.');
  }
  return true;
}
function btosInvoiceTotals_(amount, gstRate) {
  var base = btosMoney_(amount, 'invoice amount');
  var rate = Number(gstRate);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new Error('GST rate must be between 0 and 100.');
  var gst = Math.round(base * rate) / 100;
  return { amount: base, gstAmount: gst, totalAmount: Math.round((base + gst) * 100) / 100 };
}
