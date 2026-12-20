<?php
/**
 * Plugin Name: Fenix 3D Experience
 * Description: "The Anatomy of a Home Renovation" – cinematic scroll-driven 3D page. Adds a full-screen page template and a [fenix_experience] shortcode.
 * Version:     1.0.0
 * Author:      Fenix Contracting
 *
 * Install: run `npm run build`, copy the generated `dist/` folder into this plugin folder
 * (wp-content/plugins/fenix-3d-experience/dist/), zip the folder and upload it in WP → Plugins → Add New.
 */
if (!defined('ABSPATH')) exit;

define('FENIX3D_DIR', plugin_dir_path(__FILE__) . 'dist/');
define('FENIX3D_URL', plugin_dir_url(__FILE__) . 'dist/');

/* ---------- 1) Full-screen page template (recommended for the home page) ---------- */
add_filter('theme_page_templates', function ($templates) {
    $templates['fenix-3d-fullscreen'] = 'Fenix 3D Experience (full screen)';
    return $templates;
});

add_filter('template_include', function ($template) {
    if (is_singular('page') && get_page_template_slug() === 'fenix-3d-fullscreen') {
        $html = @file_get_contents(FENIX3D_DIR . 'index.html');
        if (!$html) return $template;
        // make every relative asset URL resolve inside the plugin's dist/ folder
        $html = str_replace('<head>', '<head><base href="' . esc_url(FENIX3D_URL) . '">', $html);
        // (in-page "#quote" links are handled by the experience's own JS, so the <base> tag doesn't affect them)
        // send the form to the plugin's copy of quote.php
        $html = str_replace('action="quote.php"', 'action="' . esc_url(FENIX3D_URL . 'quote.php') . '"', $html);
        echo $html;
        exit;
    }
    return $template;
});

/* ---------- 2) Shortcode for embedding inside an Elementor section ---------- */
// [fenix_experience height="100vh"] – embeds the experience in an iframe (isolated from theme CSS/JS).
add_shortcode('fenix_experience', function ($atts) {
    $a = shortcode_atts(['height' => '100vh'], $atts);
    return '<iframe src="' . esc_url(FENIX3D_URL . 'index.html') . '" title="Fenix Contracting – The Anatomy of a Home Renovation" '
         . 'style="width:100%;height:' . esc_attr($a['height']) . ';border:0;display:block" loading="eager" allow="fullscreen"></iframe>';
});
