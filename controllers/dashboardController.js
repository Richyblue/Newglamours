const dashboardService = require("../service/dashboardService");

const getDashboard = async (req,res)=>{

    try{

        const dashboard = await dashboardService();

        return res.status(200).json({

            success:true,

            dashboard

        });

    }catch(error){

        console.error(error);

        return res.status(500).json({

            success:false,

            message:error.message

        });

    }

};

module.exports = getDashboard;