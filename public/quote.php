<?php
/**
 * Fenix Contracting – free-quote form handler for Hostinger (PHP).
 * 1. Set $TO to the inbox that should receive quote requests.
 * 2. For best deliverability, create that mailbox in hPanel and use it as $FROM too.
 */
$TO   = 'info@fenixcontracting.ca';      // TODO: confirm the real address
$FROM = 'website@fenixcontracting.ca';   // TODO: a mailbox on your Hostinger domain

header('Content-Type: application/json');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(['ok' => false]); exit; }
if (!empty($_POST['website'])) { echo json_encode(['ok' => true]); exit; } // honeypot: silently drop bots

$clean = fn($k, $max = 200) => trim(mb_substr(strip_tags($_POST[$k] ?? ''), 0, $max));
$name  = $clean('name');
$email = filter_var($_POST['email'] ?? '', FILTER_VALIDATE_EMAIL);
$phone = $clean('phone', 40);
$type  = $clean('type', 60);
$msg   = $clean('message', 4000);

if ($name === '' || !$email) { http_response_code(422); echo json_encode(['ok' => false, 'error' => 'Please add your name and a valid email.']); exit; }

$body = "New quote request from the website\n\n"
      . "Name:    $name\nEmail:   $email\nPhone:   $phone\nProject: $type\n\n$msg\n";
$headers = "From: Fenix Website <$FROM>\r\nReply-To: $email\r\nContent-Type: text/plain; charset=UTF-8";
$sent = @mail($TO, "Quote request: $type – $name", $body, $headers);

if (!$sent) { http_response_code(500); echo json_encode(['ok' => false, 'error' => 'Mail failed']); exit; }
echo json_encode(['ok' => true]);
