<?php

namespace App\Console\Commands;

use App\Http\Controllers\Api\PanelApiController;
use App\Mail\DailyBackupMail;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Mail;

class SendDailyBackupMail extends Command
{
    protected $signature = 'backup:send-daily {--email= : Hedef e-posta adresini geçici olarak belirle}';

    protected $description = 'MySQL veritabanının tam JSON yedeğini oluşturup belirtilen e-posta adresine gönderir (Günlük 20:00).';

    public function handle(): int
    {
        $savedEmail = DB::table('app_settings')->where('key', 'backupEmail')->value('value');
        $targetEmail = trim((string) ($this->option('email') ?: $savedEmail ?: env('BACKUP_MAIL_TO', '')));

        if ($targetEmail === '' || !filter_var($targetEmail, FILTER_VALIDATE_EMAIL)) {
            $this->error('Geçerli bir yedek e-posta adresi tanımlı değil! Ayarlar ekranından veya .env (BACKUP_MAIL_TO) dosyasından tanımlayın.');
            return self::FAILURE;
        }

        // Pull full live snapshot from MySQL via PanelApiController::buildBootstrapData()
        $controller = app(PanelApiController::class);
        $data = $controller->buildBootstrapData();
        $data['exportedAt'] = now('Europe/Istanbul')->toIso8601String();

        $devices = collect($data['devices'] ?? []);
        $accSales = collect($data['accessorySales'] ?? []);
        $stats = [
            'devices' => $devices->count(),
            'inStockDevices' => $devices->filter(fn ($d) => ($d['status'] ?? '') === 'Stokta')->count(),
            'customers' => count($data['customers'] ?? []),
            'sales' => count($data['sales'] ?? []),
            'accessorySales' => $accSales->filter(fn ($a) => empty($a['isGift']))->count(),
            'returns' => count($data['returns'] ?? []),
            'virmans' => count($data['virmans'] ?? []),
            'expenses' => count($data['expenses'] ?? []),
        ];
        unset($devices, $accSales);

        $jsonContent = json_encode($data, JSON_UNESCAPED_UNICODE);
        unset($data);

        $dateStamp = now('Europe/Istanbul')->format('Y-m-d');
        $dateLabel = now('Europe/Istanbul')->format('d.m.Y H:i');

        // Use gzip automatically when backup >= 2 MB (keeps 100k+ backups under ~3 MB for SMTP limits!)
        if (strlen($jsonContent) >= 2 * 1024 * 1024 && function_exists('gzencode')) {
            $attachmentContent = gzencode($jsonContent, 6);
            $fileName = "mavi-iletisim-yedek-{$dateStamp}.json.gz";
            $mimeType = 'application/gzip';
        } else {
            $attachmentContent = $jsonContent;
            $fileName = "mavi-iletisim-yedek-{$dateStamp}.json";
            $mimeType = 'application/json';
        }
        unset($jsonContent);

        // Save local backup copy under storage/app/backups (keep last 30 files)
        $backupDir = storage_path('app/backups');
        if (!File::isDirectory($backupDir)) {
            File::makeDirectory($backupDir, 0755, true);
        }
        File::put($backupDir . DIRECTORY_SEPARATOR . $fileName, $attachmentContent);

        $allFiles = collect(File::files($backupDir))
            ->sortByDesc(fn ($f) => $f->getMTime())
            ->values();
        if ($allFiles->count() > 30) {
            foreach ($allFiles->slice(30) as $oldFile) {
                File::delete($oldFile->getPathname());
            }
        }

        try {
            Mail::to($targetEmail)->send(new DailyBackupMail($attachmentContent, $fileName, $mimeType, $stats, $dateLabel));

            DB::table('activity_logs')->insert([
                'id' => 'log-bkp-' . time(),
                'date' => now()->toIso8601String(),
                'user' => 'Sistem (Cron 20:00)',
                'module' => 'Ayarlar / Yedekleme',
                'action' => 'Günlük JSON Yedek Maili Gönderildi',
                'type' => 'info',
                'summary' => "Alıcı: {$targetEmail} • Dosya: {$fileName}",
                'changes' => json_encode([]),
                'detail' => "{$fileName} dosyası ({$stats['devices']} cihaz, {$stats['customers']} müşteri, {$stats['sales']} satış) {$targetEmail} adresine mail atıldı.",
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $this->info("Günlük JSON yedek başarıyla gönderildi: {$targetEmail} ({$fileName})");
            return self::SUCCESS;
        } catch (\Throwable $e) {
            $this->error('Mail gönderme hatası: ' . $e->getMessage());
            return self::FAILURE;
        }
    }
}
