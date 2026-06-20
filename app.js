// ==================== المتغيرات العامة ====================
let currentCustomerId = null;
let currentDriverId = null;
let currentAdminId = null;
let map = null;
let customerMarker = null;
let driverMarkers = {};
let orders = JSON.parse(localStorage.getItem('orders')) || [];
let drivers = JSON.parse(localStorage.getItem('drivers')) || [];
let customers = JSON.parse(localStorage.getItem('customers')) || [];
let adminUsers = {
    'admin': 'password123',
    'manager': 'manager123'
};

// ==================== وظائف عامة ====================

function switchTab(event, id) {
    document.querySelectorAll('.app-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(id + 'Section').classList.add('active');
    event.target.classList.add('active');
    
    if (id === 'admin' && currentAdminId) {
        setTimeout(() => initializeMap(), 300);
    }
}

function showAlert(message, type = 'success', containerId = 'globalAlert') {
    const alertEl = document.getElementById(containerId);
    alertEl.textContent = message;
    alertEl.className = `alert show alert-${type}`;
    
    setTimeout(() => {
        alertEl.classList.remove('show');
    }, 4000);
}

// ==================== وظائف الزبون ====================

function getConsumerLocation() {
    if (navigator.geolocation) {
        showAlert('جاري تحديد الموقع...', 'info', 'customerAlert');
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                
                const locationDisplay = document.getElementById('customerLocation');
                locationDisplay.innerHTML = `
                    📍 <strong>موقعك:</strong> خط العرض: ${lat.toFixed(4)}, خط الطول: ${lng.toFixed(4)}<br>
                    <small>تم تحديد موقعك بنجاح</small>
                `;
                locationDisplay.style.display = 'block';
                
                // حفظ الموقع
                document.getElementById('customerLocation').dataset.lat = lat;
                document.getElementById('customerLocation').dataset.lng = lng;
                
                showAlert('تم تحديد موقعك بنجاح ✓', 'success', 'customerAlert');
            },
            () => {
                showAlert('عذرًا، لم نتمكن من تحديد موقعك. تأكد من السماح بالوصول إلى الموقع.', 'error', 'customerAlert');
            }
        );
    } else {
        showAlert('جهازك لا يدعم تحديد الموقع', 'error', 'customerAlert');
    }
}

function submitCustomerOrder() {
    const name = document.getElementById('customerName').value.trim();
    const phone = document.getElementById('customerPhone').value.trim();
    const address = document.getElementById('customerAddress').value.trim();
    const notes = document.getElementById('customerNotes').value.trim();
    const deliveryType = document.getElementById('deliveryType').value;
    const locationEl = document.getElementById('customerLocation');
    const lat = locationEl.dataset.lat;
    const lng = locationEl.dataset.lng;

    if (!name || !phone || !address || !notes) {
        showAlert('الرجاء ملء جميع الحقول المطلوبة', 'error', 'customerAlert');
        return;
    }

    if (!lat || !lng) {
        showAlert('الرجاء تحديد موقعك أولاً', 'error', 'customerAlert');
        return;
    }

    // إنشاء معرّف فريد للطلب
    const orderId = 'ORD-' + Date.now();
    
    const order = {
        id: orderId,
        customerId: 'CUST-' + Date.now(),
        customerName: name,
        customerPhone: phone,
        customerAddress: address,
        customerNotes: notes,
        deliveryType: deliveryType,
        latitude: lat,
        longitude: lng,
        status: 'pending', // pending, assigned, in-progress, completed, cancelled
        driverId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        cost: getCost(deliveryType)
    };

    orders.push(order);
    localStorage.setItem('orders', JSON.stringify(orders));

    currentCustomerId = order.customerId;
    
    showAlert(`✓ تم استقبال طلبك برقم: ${orderId}`, 'success', 'customerAlert');
    
    // تفريغ النموذج
    document.getElementById('customerName').value = '';
    document.getElementById('customerPhone').value = '';
    document.getElementById('customerAddress').value = '';
    document.getElementById('customerNotes').value = '';
    document.getElementById('customerLocation').style.display = 'none';
    
    // إظهار معلومات التتبع
    displayOrderTracking(order);
}

function displayOrderTracking(order) {
    const trackingDiv = document.getElementById('orderTracking');
    const trackingInfo = document.getElementById('trackingInfo');
    
    const statusText = {
        'pending': '⏳ في انتظار موصل',
        'assigned': '📍 تم تعيين موصل',
        'in-progress': '🚚 جاري التوصيل',
        'completed': '✅ تم التوصيل',
        'cancelled': '❌ تم الإلغاء'
    };

    trackingInfo.innerHTML = `
        <strong>رقم الطلب:</strong> ${order.id}<br>
        <strong>الحالة:</strong> ${statusText[order.status]}<br>
        <strong>العنوان:</strong> ${order.customerAddress}<br>
        <strong>نوع التوصيل:</strong> ${order.deliveryType === 'express' ? 'سريع' : order.deliveryType === 'standard' ? 'عادي' : 'مجدول'}<br>
        <strong>السعر:</strong> ${order.cost} ريال<br>
        <strong>الوقت:</strong> ${new Date(order.createdAt).toLocaleString('ar-SA')}
    `;
    
    trackingDiv.style.display = 'block';
}

function getCost(deliveryType) {
    const costs = {
        'express': 15,
        'standard': 10,
        'scheduled': 8
    };
    return costs[deliveryType] || 10;
}

// ==================== وظائف الموصل ====================

function registerDriver() {
    const name = document.getElementById('driverName').value.trim();
    const phone = document.getElementById('driverPhone').value.trim();
    const email = document.getElementById('driverEmail').value.trim();
    const vehicle = document.getElementById('driverVehicle').value;

    if (!name || !phone || !email) {
        showAlert('الرجاء ملء جميع الحقول المطلوبة', 'error', 'driverAlert');
        return;
    }

    if (!/^[\w-.]+@([\w-]+\.)+[\w-]{2,4}$/.test(email)) {
        showAlert('البريد الإلكتروني غير صحيح', 'error', 'driverAlert');
        return;
    }

    // التحقق من عدم تسجيل الموصل مسبقًا
    if (drivers.find(d => d.email === email)) {
        showAlert('هذا البريد الإلكتروني مسجل بالفعل', 'error', 'driverAlert');
        return;
    }

    const driverId = 'DRV-' + Date.now();
    const driver = {
        id: driverId,
        name: name,
        phone: phone,
        email: email,
        vehicle: vehicle,
        status: 'online', // online, offline, busy
        rating: 5,
        completedOrders: 0,
        totalEarnings: 0,
        latitude: null,
        longitude: null,
        registeredAt: new Date().toISOString()
    };

    drivers.push(driver);
    localStorage.setItem('drivers', JSON.stringify(drivers));

    currentDriverId = driverId;

    showAlert(`✓ مرحبًا ${name}، تم تسجيلك بنجاح`, 'success', 'driverAlert');
    
    // إخفاء نموذج التسجيل وإظهار لوحة التحكم
    document.getElementById('driverLoginForm').style.display = 'none';
    document.getElementById('driverDashboard').style.display = 'block';
    
    // تحديث لوحة التحكم
    updateDriverDashboard();
}

function updateDriverDashboard() {
    const driver = drivers.find(d => d.id === currentDriverId);
    if (!driver) return;

    // تحديث الإحصائيات
    document.getElementById('totalOrders').textContent = driver.completedOrders;
    document.getElementById('completedOrders').textContent = driver.completedOrders;

    // عرض الطلبات المتاحة
    displayAvailableOrders();
    
    // عرض طلبات الموصل الحالية
    displayDriverOrders();
}

function displayAvailableOrders() {
    const availableOrdersDiv = document.getElementById('availableOrders');
    const pendingOrders = orders.filter(o => o.status === 'pending');

    if (pendingOrders.length === 0) {
        availableOrdersDiv.innerHTML = '<p style="color: #999; text-align: center;">لا توجد طلبات متاحة الآن</p>';
        return;
    }

    availableOrdersDiv.innerHTML = pendingOrders.map(order => `
        <div class="order-card pending">
            <div class="order-header">
                <span class="order-id">${order.id}</span>
                <span class="order-status pending">متاح</span>
            </div>
            <div class="order-details">
                <strong>الزبون:</strong> ${order.customerName}<br>
                <strong>الهاتف:</strong> ${order.customerPhone}<br>
                <strong>العنوان:</strong> ${order.customerAddress}<br>
                <strong>الملاحظات:</strong> ${order.customerNotes}<br>
                <strong>السعر:</strong> ${order.cost} ريال
            </div>
            <button class="btn" style="background: var(--secondary-color); margin-top: 10px;" onclick="acceptOrder('${order.id}')">
                ✓ قبول الطلب
            </button>
        </div>
    `).join('');
}

function acceptOrder(orderId) {
    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    order.driverId = currentDriverId;
    order.status = 'assigned';
    order.updatedAt = new Date().toISOString();

    localStorage.setItem('orders', JSON.stringify(orders));

    const driver = drivers.find(d => d.id === currentDriverId);
    showAlert(`✓ تم قبول الطلب. مستحقات التوصيل: ${order.cost} ريال`, 'success', 'driverAlert');

    updateDriverDashboard();
}

function displayDriverOrders() {
    const myOrdersDiv = document.getElementById('myOrders');
    const driverOrders = orders.filter(o => o.driverId === currentDriverId && (o.status === 'assigned' || o.status === 'in-progress'));

    if (driverOrders.length === 0) {
        myOrdersDiv.innerHTML = '<p style="color: #999; text-align: center;">لا توجد طلبات حالية</p>';
        return;
    }

    myOrdersDiv.innerHTML = driverOrders.map(order => `
        <div class="order-card in-progress">
            <div class="order-header">
                <span class="order-id">${order.id}</span>
                <span class="order-status in-progress">${order.status === 'assigned' ? 'معين' : 'جاري التوصيل'}</span>
            </div>
            <div class="order-details">
                <strong>الزبون:</strong> ${order.customerName}<br>
                <strong>الهاتف:</strong> ${order.customerPhone}<br>
                <strong>العنوان:</strong> ${order.customerAddress}
            </div>
            <button class="btn" style="background: var(--blue-color); margin-top: 10px;" onclick="startDelivery('${order.id}')">
                🚚 بدء التوصيل
            </button>
            <button class="btn" style="background: var(--success-color); margin-top: 10px;" onclick="completeDelivery('${order.id}')">
                ✅ إكمال التوصيل
            </button>
        </div>
    `).join('');
}

function startDelivery(orderId) {
    const order = orders.find(o => o.id === orderId);
    if (order) {
        order.status = 'in-progress';
        order.updatedAt = new Date().toISOString();
        localStorage.setItem('orders', JSON.stringify(orders));
        showAlert('✓ بدأ التوصيل', 'success', 'driverAlert');
        updateDriverDashboard();
    }
}

function completeDelivery(orderId) {
    const order = orders.find(o => o.id === orderId);
    if (order) {
        order.status = 'completed';
        order.updatedAt = new Date().toISOString();
        
        // تحديث معلومات الموصل
        const driver = drivers.find(d => d.id === currentDriverId);
        if (driver) {
            driver.completedOrders += 1;
            driver.totalEarnings += order.cost;
        }
        
        localStorage.setItem('orders', JSON.stringify(orders));
        localStorage.setItem('drivers', JSON.stringify(drivers));
        
        showAlert(`✓ تم إكمال التوصيل! حصلت على ${order.cost} ريال`, 'success', 'driverAlert');
        updateDriverDashboard();
    }
}

function logoutDriver() {
    currentDriverId = null;
    document.getElementById('driverLoginForm').style.display = 'block';
    document.getElementById('driverDashboard').style.display = 'none';
    
    document.getElementById('driverName').value = '';
    document.getElementById('driverPhone').value = '';
    document.getElementById('driverEmail').value = '';
    
    showAlert('تم تسجيل الخروج بنجاح', 'success', 'driverAlert');
}

// ==================== وظائف الإدارة ====================

function checkAdminLogin() {
    const username = document.getElementById('adminUser').value.trim();
    const password = document.getElementById('adminPass').value.trim();

    if (!username || !password) {
        showAlert('الرجاء ملء اسم المستخدم وكلمة المرور', 'error', 'adminAlert');
        return;
    }

    if (adminUsers[username] === password) {
        currentAdminId = username;
        document.getElementById('adminAuth').style.display = 'none';
        document.getElementById('adminDashboard').style.display = 'block';
        
        showAlert(`✓ مرحبًا ${username}`, 'success', 'adminAlert');
        
        updateAdminDashboard();
    } else {
        showAlert('بيانات الدخول غير صحيحة', 'error', 'adminAlert');
    }
}

function updateAdminDashboard() {
    // تحديث الإحصائيات
    const completedOrders = orders.filter(o => o.status === 'completed').length;
    const totalEarnings = orders.reduce((sum, o) => o.status === 'completed' ? sum + o.cost : sum, 0);
    const activeOrdersCount = orders.filter(o => o.status === 'assigned' || o.status === 'in-progress').length;

    document.getElementById('totalOrdersAdmin').textContent = orders.length;
    document.getElementById('totalDrivers').textContent = drivers.length;
    document.getElementById('totalEarnings').textContent = totalEarnings;
    document.getElementById('activeOrders').textContent = activeOrdersCount;

    // عرض الطلبات
    displayAdminOrders();
    
    // عرض الموصلين
    displayAdminDrivers();
    
    // تحديث الخريطة
    updateMap();
}

function displayAdminOrders() {
    const ordersListDiv = document.getElementById('ordersList');
    
    if (orders.length === 0) {
        ordersListDiv.innerHTML = '<p style="color: #999; text-align: center;">لا توجد طلبات</p>';
        return;
    }

    ordersListDiv.innerHTML = orders.map(order => {
        const driver = drivers.find(d => d.id === order.driverId);
        const statusClass = order.status === 'completed' ? 'completed' : order.status === 'pending' ? 'pending' : '';
        
        return `
            <div class="order-card ${statusClass}">
                <div class="order-header">
                    <span class="order-id">${order.id}</span>
                    <span class="order-status ${order.status}">${getStatusText(order.status)}</span>
                </div>
                <div class="order-details">
                    <strong>الزبون:</strong> ${order.customerName} (${order.customerPhone})<br>
                    <strong>العنوان:</strong> ${order.customerAddress}<br>
                    <strong>الموصل:</strong> ${driver ? driver.name : 'لم يتم التعيين'}<br>
                    <strong>نوع التوصيل:</strong> ${order.deliveryType === 'express' ? 'سريع' : order.deliveryType === 'standard' ? 'عادي' : 'مجدول'}<br>
                    <strong>السعر:</strong> ${order.cost} ريال<br>
                    <strong>الوقت:</strong> ${new Date(order.createdAt).toLocaleString('ar-SA')}
                </div>
            </div>
        `;
    }).join('');
}

function displayAdminDrivers() {
    const driversListDiv = document.getElementById('driversList');
    
    if (drivers.length === 0) {
        driversListDiv.innerHTML = '<p style="color: #999; text-align: center;">لا يوجد موصلون مسجلون</p>';
        return;
    }

    driversListDiv.innerHTML = drivers.map(driver => {
        const activeOrders = orders.filter(o => o.driverId === driver.id && (o.status === 'assigned' || o.status === 'in-progress')).length;
        
        return `
            <div class="driver-card">
                <div class="driver-info">
                    <div class="driver-name">👤 ${driver.name}</div>
                    <div class="driver-phone">📱 ${driver.phone}</div>
                    <div class="driver-phone">🚗 ${getVehicleType(driver.vehicle)}</div>
                    <div class="driver-rating">⭐ التقييم: ${driver.rating}/5</div>
                    <div class="driver-phone">✓ طلبات مكتملة: ${driver.completedOrders}</div>
                    <div class="driver-phone">💰 الأرباح: ${driver.totalEarnings} ريال</div>
                    <div class="driver-phone">🔴 طلبات نشطة: ${activeOrders}</div>
                </div>
            </div>
        `;
    }).join('');
}

function getStatusText(status) {
    const texts = {
        'pending': '⏳ قيد الانتظار',
        'assigned': '📍 معين',
        'in-progress': '🚚 جاري التوصيل',
        'completed': '✅ مكتمل',
        'cancelled': '❌ ملغي'
    };
    return texts[status] || status;
}

function getVehicleType(vehicle) {
    const types = {
        'bike': 'دراجة نارية',
        'car': 'سيارة',
        'bicycle': 'دراجة هوائية'
    };
    return types[vehicle] || vehicle;
}

function initializeMap() {
    if (!map) {
        map = L.map('map').setView([24.7136, 46.6753], 12); // الرياض

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 19
        }).addTo(map);
    }

    // تنظيف العلامات القديمة
    Object.values(driverMarkers).forEach(marker => marker.remove());
    driverMarkers = {};

    // إضافة علامات الموصلين
    drivers.forEach(driver => {
        if (driver.latitude && driver.longitude) {
            const marker = L.marker([driver.latitude, driver.longitude]).addTo(map);
            marker.bindPopup(`<strong>${driver.name}</strong><br>الحالة: ${driver.status}`);
            driverMarkers[driver.id] = marker;
        }
    });
}

function updateMap() {
    if (!map) {
        setTimeout(() => {
            initializeMap();
        }, 500);
        return;
    }

    // تحديث مواقع الموصلين
    drivers.forEach((driver, index) => {
        const baseLatitude = 24.7136 + (index * 0.05);
        const baseLongitude = 46.6753 + (index * 0.05);
        
        if (!driverMarkers[driver.id]) {
            const marker = L.marker([baseLatitude, baseLongitude]).addTo(map);
            marker.bindPopup(`<strong>${driver.name}</strong><br>الحالة: ${driver.status}`);
            driverMarkers[driver.id] = marker;
        }
    });
}

function logoutAdmin() {
    currentAdminId = null;
    document.getElementById('adminAuth').style.display = 'block';
    document.getElementById('adminDashboard').style.display = 'none';
    
    document.getElementById('adminUser').value = '';
    document.getElementById('adminPass').value = '';
    
    showAlert('تم تسجيل الخروج بنجاح', 'success', 'adminAlert');
}

// ==================== التهيئة ====================
document.addEventListener('DOMContentLoaded', () => {
    console.log('تطبيق إزرع ديلفري جاهز');
});