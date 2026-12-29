<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
</head>
<body style="font-family: Arial, sans-serif; background-color: #f4f7fb; color: #1e293b; padding: 24px;">
  <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
    <div style="background: #0f2557; color: #ffffff; padding: 20px 24px;">
      <div style="font-size: 18px; font-weight: bold;">Mavi İletişim — Günlük Otomatik Yedek</div>
      <div style="font-size: 12px; color: #bfdbfe; margin-top: 4px;">Tarih: {{ $dateLabel }} • Saat 20:00 Otomatik Yedekleme</div>
    </div>
    <div style="padding: 24px; font-size: 14px; line-height: 1.6;">
      <p style="margin-top: 0;">Merhaba,</p>
      <p>Mavi İletişim yönetim panelinin <strong>{{ $dateLabel }}</strong> tarihli tam MySQL JSON yedeği ekte (<code>{{ $fileName }}</code>) yer almaktadır.</p>

      <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px;">
        <tr style="background: #f8fafc;">
          <td style="padding: 8px 12px; border: 1px solid #e2e8f0;">Stoktaki / Toplam Cihaz</td>
          <td style="padding: 8px 12px; border: 1px solid #e2e8f0; text-align: right; font-weight: bold;">{{ $stats['inStockDevices'] ?? 0 }} / {{ $stats['devices'] ?? 0 }}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; border: 1px solid #e2e8f0;">Toplam Müşteri</td>
          <td style="padding: 8px 12px; border: 1px solid #e2e8f0; text-align: right; font-weight: bold;">{{ $stats['customers'] ?? 0 }}</td>
        </tr>
        <tr style="background: #f8fafc;">
          <td style="padding: 8px 12px; border: 1px solid #e2e8f0;">Toplam Satış (Cihaz + Aksesuar)</td>
          <td style="padding: 8px 12px; border: 1px solid #e2e8f0; text-align: right; font-weight: bold;">{{ $stats['sales'] ?? 0 }} + {{ $stats['accessorySales'] ?? 0 }}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; border: 1px solid #e2e8f0;">Geri Alım / Virman / Gider</td>
          <td style="padding: 8px 12px; border: 1px solid #e2e8f0; text-align: right; font-weight: bold;">{{ $stats['returns'] ?? 0 }} / {{ $stats['virmans'] ?? 0 }} / {{ $stats['expenses'] ?? 0 }}</td>
        </tr>
      </table>

      <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
        Bu yedek dosyasını ihtiyaç halinde <strong>Ayarlar → JSON Yedek Yükle (İçe Aktar)</strong> bölümünden tek tıkla geri yükleyebilirsiniz.
      </p>
    </div>
  </div>
</body>
</html>
