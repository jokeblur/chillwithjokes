<?php

return [
    'client_host' => env('REVERB_CLIENT_HOST'),
    'client_port' => (int) env('REVERB_CLIENT_PORT', 8080),
    'client_scheme' => env('REVERB_CLIENT_SCHEME', 'http'),
];
