<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class DailyBackupMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $attachmentContent,
        public string $fileName,
        public string $mimeType,
        public array $stats,
        public string $dateLabel,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: "Mavi İletişim — Günlük JSON Yedek ({$this->dateLabel})",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.daily-backup',
        );
    }

    public function attachments(): array
    {
        return [
            Attachment::fromData(fn () => $this->attachmentContent, $this->fileName)
                ->withMime($this->mimeType),
        ];
    }
}
