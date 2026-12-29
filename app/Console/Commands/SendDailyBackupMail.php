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

        $jsonContent = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        $dateStamp = now('Europe/Istanbul')->format('Y-m-d');
        $dateLabel = now('Europe/Istanbul')->format('d.m.Y H:i');
        $fileName = "mavi-iletisim-yedek-{$dateStamp}.json";

        // Save local backup copy under storage/app/backups (keep last 30 files)
        $backupDir = storage_path('app/backups');
        if (!File::isDirectory($backupDir)) {
            File::makeDirectory($backupDir, 0755, true);
        }
        File::put($backupDir . DIRECTORY_SEPARATOR . $fileName, $jsonContent);

        $allFiles = collect(File::files($backupDir))
            ->sortByDesc(fn ($f) => $f->getMTime())
            ->values();
        if ($allFiles->count() > 30) {
            foreach ($allFiles->slice(30) as $oldFile) {
                File::delete($oldFile->getPathname());
            }
        }

        $devices = $data['devices'] ?? [];
        $stats = [
            'devices' => count($devices),
            'inStockDevices' => count(array_filter($devices, fn ($d) => ($d['status'] ?? '') === 'Stokta')),
            'customers' => count($data['customers'] ?? []),
            'sales' => count($data['sales'] ?? []),
            'accessorySales' => count(array_filter($data['accessorySales'] ?? [], fn ($a) => empty($a['isGift']))),
            'returns' => count($data['returns'] ?? []),
            'virmans' => count($data['virmans'] ?? []),
            'expenses' => count($data['expenses'] ?? []),
        ];

        try {
            Mail::to($targetEmail)->send(new DailyBackupMail($jsonContent, $fileName, $stats, $dateLabel));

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
