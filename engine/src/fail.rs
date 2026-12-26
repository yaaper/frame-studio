//! What can go wrong, in words for the person.
use crate::model::Question;
use crate::shape::Issue;

#[derive(Debug, Clone)]
pub enum Fail {
    Say(String),
    /// Data that does not have the right shape.
    Shape(Vec<Issue>),
    /// The person stopped it.
    Stop,
    /// Nothing that is asked of Claude would work now: the plan is used up, or nobody is signed in.
    Halt(String),
    /// A video chip or its driver gave up. Another encoder may still do it.
    Encoder(String),
    /// Claude cannot go on without an answer.
    Ask(Question),
}
pub type Res<T = ()> = Result<T, Fail>;
impl std::fmt::Display for Fail {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Fail::Say(s) | Fail::Encoder(s) | Fail::Halt(s) => f.write_str(s),
            Fail::Shape(i) => f.write_str(&i.iter().take(8).map(|x| x.to_string()).collect::<Vec<_>>().join("; ")),
            Fail::Stop => f.write_str("Stopped."),
            Fail::Ask(q) => f.write_str(&q.text),
        }
    }
}
impl std::error::Error for Fail {}
impl From<&str> for Fail { fn from(s: &str) -> Self { Fail::Say(s.into()) } }
impl From<String> for Fail { fn from(s: String) -> Self { Fail::Say(s) } }
impl From<std::io::Error> for Fail { fn from(e: std::io::Error) -> Self { Fail::Say(e.to_string()) } }
impl From<serde_json::Error> for Fail { fn from(e: serde_json::Error) -> Self { Fail::Say(e.to_string()) } }
impl From<Vec<Issue>> for Fail { fn from(i: Vec<Issue>) -> Self { Fail::Shape(i) } }
pub fn no<T>(s: impl Into<String>) -> Res<T> { Err(Fail::Say(s.into())) }
