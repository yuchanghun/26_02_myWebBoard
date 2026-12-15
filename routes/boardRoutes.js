// express module 불러오기
const express = require('express');
// 라우터 생성
const router = express.Router();
//라우팅 설정
router.route('/write')
.get((req,res) => {
    if (!req.session.userid) {
        return res.redirect('/users/login');
    }

    res.render('write', {userid: req.session.userid});
})
.post(async(req,res) => {
    //post data 가져오기
    if (!req.session.userid) {
        return res.redirect('/users/login');
    }

    const userid = req.session.userid;
    const {title, content} = req.body;

    if (!title || !content) {
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    //mysql 연결 불러오기
    let dbConn = require('../db/dbConnect')

    // 글등록
    try{
        let sql = `insert into board values(Null, '${userid}', '${title}', '${content}', 0,now(),'')`;
        let [results] = await dbConn.query(sql);
        console.log('글쓰기 성공', results);
        // 방금 작성한 글번호 조회
        sql = `select idx from board where userid = '${userid}' order by idx desc limit 1`;
        let [rows] = await dbConn.query(sql);

        return res.render('write_res', {error: false, idx: rows[0].idx});

    } catch(err){
        console.error('쿼리 실행 오류:', err);
        return res.status(400).send('쿼리 실행 오류');
    }
});

//리스트 페이지
router.route('/list{/*page}') 
.get(async(req,res)=>{
    req.session.keyword = '';
    let page = req.params.page || 0; //page가 없으면 0
    //db연결
    let dbConn = require('../db/dbConnect');
    // 전체 글의 수 확인
    let totalCount = 0; // 전체 글 수 
    let pageCount = 5;  // 페이지당 글 수
    let totalPage =0;   // 전체 페이지 수
    let offset = 0;     // 페이지의 첫 글의 위치
    try{
        let sql = 'select count(*) as cnt from board';  //전체 레코드 수 조회
        let [results] = await dbConn.query(sql);
        totalCount = results[0].cnt;
        totalPage = Math.ceil(totalCount/pageCount);
        if(page < 0 ) page = 0;
        if( page>= totalPage) page = totalPage-1;
        offset = page * pageCount;

    } catch (err) {
        console.error('전체 글 개수 조회 오류:', err)
        return res.status(400).send('게시판 목록 조회 오류')
    }

    //해당 페이지의 글 목록 조회
    try{
        let sql = `select idx, userid, title, reg_date, hit from board order by idx desc limit ${offset}, ${pageCount}`;
        let [rows] = await dbConn.query(sql);
        return res.render('list', {rows: rows, page: page, totalPage: totalPage, search: false});

    } catch(err){
        console.error(`${page}) 페이지 글목록 조회 오류:`, err);
        return res.status(400).send('게시판 목록 조회 오류');
    }
});

//글 보기
router.route('/view/:idx{/*page}')
.get(async (req,res)=>{
    // 글번호 파라매터 받기
    let idx = req.params.idx;
    let page = req.params.page || 0;

    //db 연결
    let dbConn = require('../db/dbConnect');

    function nl2br(str){
        if( typeof str != 'string') return str;
        return str.replace(/\n/g, '<br>');
    }

    try{
        //해당 글 불러오기
        let sql = `select * from board where idx = ${idx}`;
        let [rows] = await dbConn.query(sql);

        if (rows.length == 0)
            return res.status(400).send('글이 존재하지 않습니다');

        // 작성자가 아닌 경우 조회수 증가
        if (rows[0].userid != req.session.userid) {
            sql = `update board set hit = hit + 1 where idx = ${idx}`;
            await dbConn.query(sql);
            rows[0].hit = rows[0].hit + 1;
        }

        // 개행 처리
        rows[0].content = nl2br(rows[0].content);
        // 댓글 목록 조회
        sql = `select * from reply where board_idx = ${parseInt(idx)} order by idx desc`;
        let [replies] = await dbConn.query(sql);
        return res.render('view', {row: rows[0], page: page, userid: req.session.userid, replies: replies, search: req.session.keyword});

    } catch(err) {
        console.error(`${idx} 번호글 조회 오류:`, err);
        res.status(400).send('글 조회 오류');
    }
})

//글 수정
router.route('/edit/:idx')
.get (async (req,res)=>{
    let idx= req.params.idx;
    //글 조회
    //db 연
    let dbConn = require('../db/dbConnect');

    try{
        //해당 글 불러오기
        let sql = `select * from board where idx = ${idx}`;
        let [rows] = await dbConn.query(sql);
        if (rows.length == 0) return res.status(400).send('글이 존재하지 않습니다');   
        if (rows[0].userid != req.session.userid) {
            return res.status(403).send('글 작성자만 수정할 수 있습니다.');
        }

        return res.render('edit', {row: rows[0]}); 
    } catch(err) {
        console.error(`${idx} 번호글 조회 오류:`, err);
        res.status(400).send('글 조회 오류');
    }
})
.post( async (req, res)=>{
    let idx = parseInt(req.params.idx);
    // post data 가져오기
    let {userid, title,content} = req.body;
    if( !userid || !title || !content) {
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }
    // db 연결
    let dbConn = require('../db/dbConnect');

    try{
        //글 수정 쿼리
        let sql = `update board set title= '${title}', content='${content}' where idx = ${idx} and userid = '${req.session.userid}'`;
        let [results] = await dbConn.query(sql);

        if (results.affectedRows == 0) {
            return res.status(403).send('글 작성자만 수정할 수 있습니다.');
        }

        return res.render('edit_res', {error: false, idx: idx});
    } catch(err) {
        console.error('update 쿼리 오류:', err);
        return res.render('edit_res', {error: true});
    }
})

// 글 삭제
router.route('/del/:idx')
.get(async (req, res) => {
    let idx = parseInt(req.params.idx);
    let dbConn = require('../db/dbConnect');

    try {
        let sql = `select * from board where idx = ${idx}`;
        let [rows] = await dbConn.query(sql);

        if (rows.length == 0) {
            return res.status(400).send('글이 존재하지 않습니다');
        }

        if (rows[0].userid != req.session.userid) {
            return res.status(403).send('글 작성자만 삭제할 수 있습니다.');
        }

        return res.render('del', {idx: idx});

    } catch(err) {
        console.error('글 조회 오류:', err);
        return res.status(400).send('글 조회 오류');
    }
})

.post(async (req, res)=> {
    let idx = parseInt(req.params.idx);
    //db 연결
    let dbConn = require('../db/dbConnect');
    try{
        let sql = `delete from board where idx = ${idx} and userid = '${req.session.userid}'`;
        let [results] = await dbConn.query(sql);

        if (results.affectedRows == 0) {
            return res.status(403).send('글 작성자만 삭제할 수 있습니다.');
        }

        return res.render('del_res', {error: false});
    } catch(err) {
        console.error('delete 쿼리 오류:', err);
        return res.render('del_res', {error: true});
    }

});

// 제목 검색
router.route('/search')
.post(async (req, res) => {
    const {keyword} = req.body;

    if (!keyword) {
        return res.redirect('/board/list');
    }
    req.session.keyword = keyword;

    let dbConn = require('../db/dbConnect');

    try {
        let sql = `select idx, userid, title, reg_date, hit from board where title like ? order by idx desc`;
        let [rows] = await dbConn.query(sql, ['%' + keyword + '%']);

        return res.render('list', {rows: rows, page: 0, totalPage: 1, search: true});

    } catch(err) {
        console.error('검색 오류:', err);
        return res.status(400).send('검색 오류');
    }
})
.get(async (req, res) => {
    let keyword = req.session.keyword;

    if (!keyword) {
        return res.redirect('/board/list');
    }

    let dbConn = require('../db/dbConnect');

    try {
        let sql = `select idx, userid, title, reg_date, hit from board where title like ? order by idx desc`;
        let [rows] = await dbConn.query(sql, ['%' + keyword + '%']);

        return res.render('list', {rows: rows, page: 0, totalPage: 1, search: true});

    } catch(err) {
        console.error('검색 오류:', err);
        return res.status(400).send('검색 오류');
    }
});

// 댓글 등록
router.route('/reply/:idx{/*page}')
.post(async (req, res) => {
    let idx = parseInt(req.params.idx);
    let page = req.params.page || 0;

    if (!req.session.userid) {
        return res.redirect('/users/login');
    }

    let userid = req.session.userid;
    let {content} = req.body;

    if (!idx || !content) {
        return res.status(400).send('댓글 내용을 입력해주세요.');
    }

    let dbConn = require('../db/dbConnect');

    try {
        let sql = 'insert into reply (board_idx, userid, content, reg_date) values (?, ?, ?, now())';
        let [results] = await dbConn.query(sql, [idx, userid, content]);

        return res.redirect(`/board/view/${idx}/${page}`);

    } catch(err) {
        console.error('댓글 등록 오류:', err);
        return res.status(400).send('댓글 등록 오류');
    }
});

// 모듈 내보내기
module.exports = router;
