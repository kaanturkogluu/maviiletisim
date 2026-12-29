<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Her gün saat 20:00'de (Türkiye saati) tam MySQL JSON yedeğini belirtilen e-postaya gönder
Schedule::command('backup:send-daily')
    ->dailyAt('20:00')
    ->timezone('Europe/Istanbul')
    ->withoutOverlapping();
