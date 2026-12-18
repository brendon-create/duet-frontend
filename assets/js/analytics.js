/**
 * PostHog 共用初始化（顧客會看到的頁面都引用這支）
 *
 * 登入過後台的瀏覽器會被標記為內部人員（localStorage duet_internal = '1'，由 admin.html 寫入），
 * 這些瀏覽器照常 init（頁面上的 posthog.capture() 等呼叫才不會報錯），
 * 但用 opt_out_capturing_by_default 讓它不送任何事件、不錄 session replay。
 *
 * 要放在 meta-pixel.js 之前，meta-pixel.js 註冊 UTM super properties 時 posthog 才已存在。
 */
!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="capture identify alias people.set people.set_once set_config register register_once unregister opt_out_capturing has_opted_out_capturing opt_in_capturing reset isFeatureEnabled onFeatureFlags getFeatureFlag getFeatureFlagPayload reloadFeatureFlags group updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures getActiveMatchingSurveys getSurveys onSessionId".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
(function () {
    var internal = false;
    try {
        internal = localStorage.getItem('duet_internal') === '1';
    } catch (e) {
        // 無痕模式等情況讀不到 localStorage，視為一般訪客
    }
    posthog.init('phc_ouDRrx6CU24mFEBcGk5HV4tgGPV8dySaJ7Y4Fot8Qm2k', {
        api_host: 'https://us.i.posthog.com',
        person_profiles: 'identified_only',
        persistence: 'localStorage',
        opt_out_capturing_by_default: internal
    });
})();
