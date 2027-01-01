pub mod external;
mod handlers;
mod http_parser;
mod mitm_addon;
mod server;

pub use http_parser::{
    parse_host_port, parse_request_head, parse_response_head, truncate_utf8, ParsedRequestHead,
};
pub use server::{
    detect_lan_ip, get_proxy_status, start_proxy_server, start_proxy_server_headless,
    stop_proxy_server, ProxyRuntime,
};
