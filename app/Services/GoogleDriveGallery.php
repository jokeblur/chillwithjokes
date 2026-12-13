<?php

namespace App\Services;

use App\Models\GoogleDriveConnection;
use Google\Client;
use Google\Service\Drive;
use Google\Service\Drive\DriveFile;
use Google\Service\Drive\Permission;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Psr\Http\Message\ResponseInterface;
use RuntimeException;

class GoogleDriveGallery
{
    public function configured(): bool
    {
        return filled(config('services.google_drive.client_id'))
            && filled(config('services.google_drive.client_secret'))
            && filter_var(config('services.google_drive.account_email'), FILTER_VALIDATE_EMAIL) !== false;
    }

    public function client(): Client
    {
        if (! $this->configured()) {
            throw new RuntimeException('Pengaturan Google Drive belum lengkap.');
        }
        $client = new Client;
        $client->setClientId(config('services.google_drive.client_id'));
        $client->setClientSecret(config('services.google_drive.client_secret'));
        $client->setRedirectUri(route('admin.google-drive.callback'));
        $client->setScopes(['openid', 'email', Drive::DRIVE_FILE]);
        $client->setAccessType('offline');
        $client->setPrompt('consent');

        return $client;
    }

    public function connect(string $code, string $verifier, string $nonce): void
    {
        $client = $this->client();
        $token = $client->fetchAccessTokenWithAuthCode($code, $verifier);
        if (! isset($token['refresh_token'], $token['id_token']) || ! is_string($token['refresh_token']) || ! is_string($token['id_token'])) {
            throw new RuntimeException('Google tidak memberikan izin akses yang diperlukan.');
        }
        $identity = $client->verifyIdToken($token['id_token']);
        if (! is_array($identity) || ! isset($identity['email'], $identity['nonce'])
            || ! is_string($identity['email']) || ! is_string($identity['nonce'])
            || ! ($identity['email_verified'] ?? false)
            || ! hash_equals($nonce, $identity['nonce'])
            || strcasecmp($identity['email'], (string) config('services.google_drive.account_email')) !== 0) {
            throw new RuntimeException('Akun Google tidak sesuai dengan akun yang dikonfigurasi.');
        }
        $connection = GoogleDriveConnection::find(1);
        if ($connection && strcasecmp($connection->account_email, $identity['email']) !== 0) {
            throw new RuntimeException('Akun Google berbeda dari koneksi yang tersimpan.');
        }
        $folder = $connection?->folder_id;
        if (! $folder) {
            $drive = new Drive($client);
            $created = $drive->files->create(new DriveFile(['name' => 'Trip Planner 2027', 'mimeType' => 'application/vnd.google-apps.folder']), ['fields' => 'id']);
            $folder = $created->getId();
            if (! is_string($folder) || $folder === '') {
                throw new RuntimeException('Folder Google Drive gagal dibuat.');
            }
        }
        $connection ??= new GoogleDriveConnection;
        $connection->id = 1;
        $connection->fill(['account_email' => $identity['email'], 'folder_id' => $folder, 'refresh_token' => $token['refresh_token']]);
        $connection->save();
    }

    public function upload(UploadedFile $file): string
    {
        $connection = GoogleDriveConnection::findOrFail(1);
        $drive = $this->drive($connection);
        $contents = file_get_contents($file->getRealPath());
        if ($contents === false) {
            throw new RuntimeException('Foto tidak dapat dibaca.');
        }
        $mime = $file->getMimeType();
        if (! is_string($mime)) {
            throw new RuntimeException('Jenis foto tidak dapat dibaca.');
        }
        $created = $drive->files->create(new DriveFile([
            'name' => Str::uuid()->toString().'.'.$file->extension(),
            'parents' => [$connection->folder_id],
        ]), ['data' => $contents, 'mimeType' => $mime, 'uploadType' => 'multipart', 'fields' => 'id']);
        $id = $created->getId();
        if (! is_string($id) || $id === '') {
            throw new RuntimeException('Google Drive tidak mengembalikan ID foto.');
        }
        try {
            $drive->permissions->create($id, new Permission(['type' => 'anyone', 'role' => 'reader']), ['fields' => 'id']);
        } catch (\Throwable $exception) {
            try {
                $drive->files->delete($id);
            } catch (\Throwable $cleanup) {
                Log::error('Gagal membersihkan foto Google Drive.', ['exception_type' => $cleanup::class]);
            }
            throw $exception;
        }

        return 'drive:'.$id;
    }

    public function removeFailedUpload(string $path): void
    {
        $this->drive(GoogleDriveConnection::findOrFail(1))->files->delete(substr($path, 6));
    }

    public function delete(string $path): void
    {
        $this->drive(GoogleDriveConnection::findOrFail(1))->files->delete(substr($path, 6));
    }

    public function download(string $path): ResponseInterface
    {
        $response = $this->drive(GoogleDriveConnection::findOrFail(1))->files->get(substr($path, 6), ['alt' => 'media']);
        if (! $response instanceof ResponseInterface) {
            throw new RuntimeException('Foto Google Drive gagal dibaca.');
        }

        return $response;
    }

    private function drive(GoogleDriveConnection $connection): Drive
    {
        $client = $this->client();
        $key = 'google-drive-access:'.hash('sha256', $connection->refresh_token.(string) config('services.google_drive.client_id'));
        $cached = Cache::get($key);
        if (is_string($cached)) {
            $token = Crypt::decrypt($cached);
            if (is_array($token) && isset($token['access_token'], $token['created'], $token['expires_in'])
                && is_string($token['access_token']) && is_numeric($token['created']) && is_numeric($token['expires_in'])
                && (int) $token['created'] + (int) $token['expires_in'] > time() + 60) {
                $client->setAccessToken($token);

                return new Drive($client);
            }
        }
        $token = $client->fetchAccessTokenWithRefreshToken($connection->refresh_token);
        if (! isset($token['access_token']) || ! is_string($token['access_token']) || $token['access_token'] === '') {
            throw new RuntimeException('Google Drive perlu dihubungkan kembali.');
        }
        if (isset($token['expires_in'], $token['created']) && is_numeric($token['expires_in']) && is_numeric($token['created'])) {
            $ttl = (int) $token['created'] + (int) $token['expires_in'] - time() - 60;
            if ($ttl > 0) {
                Cache::put($key, Crypt::encrypt([
                    'access_token' => $token['access_token'],
                    'created' => (int) $token['created'],
                    'expires_in' => (int) $token['expires_in'],
                ]), $ttl);
            }
        }

        return new Drive($client);
    }
}
